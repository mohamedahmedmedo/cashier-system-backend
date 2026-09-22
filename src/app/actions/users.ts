'use server';

import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { requireAdmin } from '@/lib/auth';
import { revalidatePath } from 'next/cache';
import { hashPin } from '@/lib/auth';

export async function listUsers() {
  await requireAdmin();
  const supabase = await createClient();
  const { data } = await supabase
    .from('users')
    .select('id, username, full_name, phone, role, is_active, base_salary, commission_rate, telegram_chat_id, last_login_at, created_at')
    .order('created_at', { ascending: false });
  return data ?? [];
}

export async function createUser(input: {
  email: string;
  password: string;
  username: string;
  full_name: string;
  phone?: string;
  role: 'admin' | 'cashier' | 'viewer' | 'super_admin';
  base_salary?: number;
  commission_rate?: number;
}) {
  await requireAdmin();
  const service = createServiceClient();

  // 1. Create auth user
  const { data: authData, error: authError } = await service.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: {
      username: input.username,
      full_name: input.full_name,
      role: input.role,
    },
  });

  if (authError) {
    if (authError.message.includes('already')) {
      return { error: 'الإيميل مستخدم بالفعل' };
    }
    return { error: authError.message };
  }

  // 2. Trigger should auto-create profile, but ensure it's correct
  await service
    .from('users')
    .update({
      username: input.username,
      full_name: input.full_name,
      phone: input.phone ?? null,
      role: input.role,
      base_salary: input.base_salary ?? 0,
      commission_rate: input.commission_rate ?? 0,
    })
    .eq('id', authData.user.id);

  revalidatePath('/users');
  return { success: true };
}

export async function updateUser(id: string, input: {
  full_name?: string;
  phone?: string;
  role?: 'admin' | 'cashier' | 'viewer' | 'super_admin';
  is_active?: boolean;
  base_salary?: number;
  commission_rate?: number;
}) {
  const actor = await requireAdmin();

  // Only super_admin can touch roles, activation, or salary fields —
  // prevents an admin from self-promoting to super_admin.
  if (input.role !== undefined || input.is_active !== undefined ||
      input.base_salary !== undefined || input.commission_rate !== undefined) {
    if (actor.role !== 'super_admin') {
      return { error: 'تعديل الصلاحيات أو الراتب يتطلب صلاحية مدير عام' };
    }
    // Even super_admin cannot create/demote another super_admin from here
    if (input.role === 'super_admin') {
      return { error: 'لا يمكن تعيين super_admin من هذه الشاشة' };
    }
  }

  // Whitelist updatable fields — never spread raw input into the query
  const update: Record<string, unknown> = {};
  if (input.full_name !== undefined) update.full_name = String(input.full_name).trim().slice(0, 200);
  if (input.phone !== undefined) update.phone = input.phone ? String(input.phone).trim().slice(0, 50) : null;
  if (input.role !== undefined) update.role = input.role;
  if (input.is_active !== undefined) update.is_active = !!input.is_active;
  if (input.base_salary !== undefined) update.base_salary = Math.max(0, Number(input.base_salary) || 0);
  if (input.commission_rate !== undefined) update.commission_rate = Math.min(100, Math.max(0, Number(input.commission_rate) || 0));

  if (Object.keys(update).length === 0) {
    return { error: 'لا يوجد تغييرات' };
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from('users')
    .update(update)
    .eq('id', id);

  if (error) return { error: error.message };
  revalidatePath('/users');
  return { success: true };
}

export async function setUserPin(userId: string, pin: string) {
  await requireAdmin();
  const supabase = await createClient();

  if (!/^\d{4,6}$/.test(pin)) {
    return { error: 'PIN لازم يكون 4-6 أرقام' };
  }

  const pin_hash = await hashPin(pin);

  const { error } = await supabase
    .from('users')
    .update({ pin_hash })
    .eq('id', userId);

  if (error) return { error: error.message };
  return { success: true };
}

export async function linkTelegramChat(userId: string, chatId: string) {
  await requireAdmin();
  const supabase = await createClient();

  const { error } = await supabase
    .from('users')
    .update({ telegram_chat_id: chatId })
    .eq('id', userId);

  if (error) return { error: error.message };
  return { success: true };
}