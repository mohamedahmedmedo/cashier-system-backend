'use server';

import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { rateLimit, getClientIp } from '@/lib/rate-limit';

// Account-lockout policy
const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

interface UserProfileLite {
  id: string;
  failed_login_count: number;
  locked_until: string | null;
  is_active: boolean;
}

/**
 * Check whether an account is currently locked out from too many failed attempts.
 * Returns the human-readable reason if locked, or null if login may proceed.
 */
async function checkAccountLock(service: ReturnType<typeof createServiceClient>, userId: string): Promise<string | null> {
  const { data } = await service
    .from('users')
    .select('failed_login_count, locked_until, is_active')
    .eq('id', userId)
    .maybeSingle() as { data: UserProfileLite | null };

  if (!data) return 'بيانات الدخول غير صحيحة';
  if (!data.is_active) return 'هذا الحساب معطّل. تواصل مع الأدمن.';

  if (data.locked_until) {
    const lockedUntilMs = new Date(data.locked_until).getTime();
    if (lockedUntilMs > Date.now()) {
      const remainingMin = Math.ceil((lockedUntilMs - Date.now()) / 60_000);
      return `الحساب مقفل بسبب محاولات فاشلة متكررة. حاول بعد ${remainingMin} دقيقة.`;
    }
  }
  return null;
}

async function recordFailedLogin(service: ReturnType<typeof createServiceClient>, userId: string): Promise<void> {
  const { data } = await service
    .from('users')
    .select('failed_login_count')
    .eq('id', userId)
    .maybeSingle() as { data: { failed_login_count: number } | null };

  const current = data?.failed_login_count ?? 0;
  const next = current + 1;

  const update: Record<string, unknown> = {
    failed_login_count: next,
    last_failed_login_at: new Date().toISOString(),
  };

  // Lock the account once threshold is reached
  if (next >= MAX_FAILED_LOGINS) {
    update.locked_until = new Date(Date.now() + LOCKOUT_MS).toISOString();
  }

  await service.from('users').update(update).eq('id', userId);
}

export async function loginAction(formData: FormData) {
  const email = String(formData.get('email') ?? '').trim().slice(0, 255);
  const password = String(formData.get('password') ?? '');

  const hdrs = await headers();
  const ip = getClientIp(hdrs);

  // Rate limit: max 5 login attempts per IP per 15 minutes (brute-force protection)
  if (!rateLimit(`login:${ip}`, { limit: 5, windowMs: 15 * 60 * 1000 })) {
    return { error: 'محاولات كثيرة جداً. انتظر 15 دقيقة وحاول تاني.' };
  }

  // Honeypot: bots auto-fill hidden fields. If filled, silently pretend success.
  const website = String(formData.get('website') ?? '');
  if (website) {
    redirect('/pos');
  }

  if (!email || !password) {
    return { error: 'يرجى إدخال اسم المستخدم وكلمة المرور' };
  }

  if (password.length > 1024) {
    return { error: 'خطأ في تسجيل الدخول' };
  }

  const supabase = await createClient();
  const service = createServiceClient();

  let loginEmail = email;
  let profileId: string | null = null;

  // If the user entered a username (not email), look up their email via service role
  if (!email.includes('@')) {
    // First check the username exists in public.users
    const { data: profile } = await service
      .from('users')
      .select('id')
      .eq('username', email)
      .eq('is_active', true)
      .maybeSingle() as { data: { id: string } | null };

    if (!profile) {
      return { error: 'اسم المستخدم غير صحيح' };
    }

    profileId = profile.id;

    // Check lockout BEFORE attempting auth (saves a Supabase auth call)
    const lockMsg = await checkAccountLock(service, profile.id);
    if (lockMsg) return { error: lockMsg };

    // Get the user's email from auth.users
    const { data: authUser, error: authError } = await service.auth.admin.getUserById(profile.id);
    if (authError || !authUser?.user?.email) {
      return { error: 'اسم المستخدم غير صحيح' };
    }
    loginEmail = authUser.user.email;
  }

  // Pre-check: if we can list users, detect common misconfigurations
  // (unconfirmed email, banned). If the admin API is unavailable, skip the
  // pre-check entirely and fall through to the real auth attempt.
  try {
    const { data: list, error: listError } = await service.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });

    if (!listError && list?.users) {
      const found = list.users.find(
        (u) => u.email?.toLowerCase() === loginEmail.toLowerCase()
      );
      if (!found) {
        return { error: 'مفيش حساب بالإيميل ده. اتأكد من الأدمن إن الحساب اتعمل.' };
      }
      if (!found.email_confirmed_at) {
        return { error: 'الإيميل مش متأكد. من Supabase: Authentication → Users → Confirm.' };
      }
      if (found.banned_until && new Date(found.banned_until).getTime() > Date.now()) {
        return { error: 'الحساب موقوف مؤقتًا.' };
      }
    }
    // If listError happened, skip pre-check and let signInWithPassword report it.
  } catch {
    // Admin API unavailable — skip pre-check, rely on the real auth attempt below.
  }

  const { error, data } = await supabase.auth.signInWithPassword({
    email: loginEmail,
    password,
  });

  if (error) {
    // Increment failed_login_count for the resolved account (if we know who it was)
    if (profileId) {
      await recordFailedLogin(service, profileId);
    }

    // Audit failed login so the DB detector can fire alerts on brute force
    await service.from('audit_log').insert({
      user_id: profileId,
      action: 'auth.login.failed',
      ip_address: ip === 'unknown' ? null : ip,
      user_agent: hdrs.get('user-agent'),
    });

    // Surface the real reason so misconfiguration is easy to diagnose
    const msg = (error.message || '').toLowerCase();
    if (msg.includes('email not confirmed')) {
      return { error: 'الإيميل مش متأكد. اعمله تأكيد من Supabase (Authentication → Users → Confirm).' };
    }
    if (msg.includes('invalid login credentials')) {
      return { error: 'الإيميل أو الباسورد غير صحيح.' };
    }
    if (msg.includes('user is banned') || msg.includes('banned')) {
      return { error: 'الحساب موقوف. تواصل مع الأدمن.' };
    }
    if (msg.includes('too many requests') || msg.includes('rate limit')) {
      return { error: 'محاولات كثيرة. استنى شوية وحاول تاني.' };
    }

    return { error: `فشل الدخول: ${error.message}` };
  }

  if (!data.user) {
    return { error: 'فشل تسجيل الدخول' };
  }

  // Update last_login_at — the DB trigger will reset failed_login_count + locked_until
  await service
    .from('users')
    .update({
      last_login_at: new Date().toISOString(),
    })
    .eq('id', data.user.id);

  // Audit log
  await service.from('audit_log').insert({
    user_id: data.user.id,
    action: 'auth.login',
    ip_address: hdrs.get('x-forwarded-for') || hdrs.get('x-real-ip'),
    user_agent: hdrs.get('user-agent'),
  });
}

export async function logoutAction() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (user) {
    try {
      const service = createServiceClient();
      await service.from('audit_log').insert({
        user_id: user.id,
        action: 'auth.logout',
      });
    } catch {
      // ignore audit failure on logout
    }
  }

  await supabase.auth.signOut();
  redirect('/login');
}