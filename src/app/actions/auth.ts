'use server';

import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { rateLimit, getClientIp } from '@/lib/rate-limit';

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

  let loginEmail = email;

  // If the user entered a username (not email), look up their email via service role
  if (!email.includes('@')) {
    const service = createServiceClient();

    // First check the username exists in public.users
    const { data: profile } = await service
      .from('users')
      .select('id')
      .eq('username', email)
      .eq('is_active', true)
      .maybeSingle();

    if (!profile) {
      return { error: 'اسم المستخدم غير صحيح' };
    }

    // Get the user's email from auth.users
    const { data: authUser, error: authError } = await service.auth.admin.getUserById(profile.id);
    if (authError || !authUser?.user?.email) {
      return { error: 'اسم المستخدم غير صحيح' };
    }
    loginEmail = authUser.user.email;
  }

  const { error, data } = await supabase.auth.signInWithPassword({
    email: loginEmail,
    password,
  });

  if (error) {
    return { error: 'بيانات الدخول غير صحيحة' };
  }

  if (!data.user) {
    return { error: 'فشل تسجيل الدخول' };
  }

  // Update last_login_at (using service to bypass RLS)
  const service = createServiceClient();
  await service
    .from('users')
    .update({
      last_login_at: new Date().toISOString(),
      failed_login_count: 0,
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