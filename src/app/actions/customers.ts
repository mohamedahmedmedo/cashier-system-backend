'use server';

import { createClient } from '@/lib/supabase/server';
import { requireUser } from '@/lib/auth';
import { revalidatePath } from 'next/cache';

export async function searchCustomers(query: string, limit = 20) {
  await requireUser();
  const supabase = await createClient();
  const q = query.trim().slice(0, 100);

  let queryBuilder = supabase
    .from('customers')
    .select('id, name, phone, total_purchases, created_at')
    .order('total_purchases', { ascending: false })
    .limit(Math.min(limit, 100));

  if (q.length > 0) {
    // Strip PostgREST or-filter special chars to prevent filter injection
    const safe = q.replace(/[,()]/g, '');
    queryBuilder = queryBuilder.or(`name.ilike.%${safe}%,phone.ilike.%${safe}%`);
  }

  const { data, error } = await queryBuilder;
  if (error) return [];
  return data ?? [];
}

export async function getCustomer(id: string) {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('customers')
    .select(`
      id, name, phone, notes, total_purchases, created_at,
      sales:sales(
        id, invoice_number, total, payment_method, status, created_at
      )
    `)
    .eq('id', id)
    .maybeSingle();

  if (error || !data) return null;

  // Sort sales by created_at desc
  if (data.sales) {
    data.sales = (data.sales as any[]).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }

  return data;
}

export async function createCustomer(input: { name: string; phone?: string; notes?: string }) {
  await requireUser();
  const supabase = await createClient();

  // Validate lengths to prevent abuse
  const name = String(input.name ?? '').trim().slice(0, 200);
  const phone = input.phone ? String(input.phone).trim().slice(0, 50) : null;
  const notes = input.notes ? String(input.notes).trim().slice(0, 1000) : null;

  if (!name) {
    return { error: 'اسم العميل مطلوب' };
  }

  const { data, error } = await supabase
    .from('customers')
    .insert({ name, phone, notes })
    .select()
    .single();

  if (error) return { error: error.message };
  return { success: true, customer: data };
}

export async function updateCustomer(id: string, input: { name?: string; phone?: string; notes?: string }) {
  await requireUser();
  const supabase = await createClient();

  const update: any = {};
  if (input.name !== undefined) update.name = String(input.name).trim().slice(0, 200);
  if (input.phone !== undefined) update.phone = input.phone ? String(input.phone).trim().slice(0, 50) : null;
  if (input.notes !== undefined) update.notes = input.notes ? String(input.notes).trim().slice(0, 1000) : null;

  const { error } = await supabase
    .from('customers')
    .update(update)
    .eq('id', id);

  if (error) return { error: error.message };
  revalidatePath('/customers');
  return { success: true };
}