import 'server-only';
import { createClient } from './supabase/server';
import { redirect } from 'next/navigation';
import bcrypt from 'bcryptjs';

export type UserRole = 'super_admin' | 'admin' | 'cashier' | 'viewer';

export interface CurrentUser {
  id: string;
  email: string;
  username: string;
  full_name: string;
  role: UserRole;
  phone: string | null;
  telegram_chat_id: string | null;
  is_active: boolean;
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) return null;

  const { data: profile, error: profileError } = await supabase
    .from('users')
    .select('*')
    .eq('id', user.id)
    .single();

  if (profileError || !profile) return null;

  if (!profile.is_active) return null;

  return {
    id: profile.id,
    email: user.email!,
    username: profile.username,
    full_name: profile.full_name,
    role: profile.role,
    phone: profile.phone,
    telegram_chat_id: profile.telegram_chat_id,
    is_active: profile.is_active,
  };
}

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== 'admin' && user.role !== 'super_admin') {
    redirect('/pos');
  }
  return user;
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export async function hashPin(pin: string): Promise<string> {
  return bcrypt.hash(pin, 8);
}

export function generateDeviceId(): string {
  // Stable-ish device fingerprint for shift tracking
  // In production, you'd use a proper fingerprinting lib
  const seed = `${process.platform}-${Date.now()}-${Math.random()}`;
  return Buffer.from(seed).toString('base64').slice(0, 22);
}