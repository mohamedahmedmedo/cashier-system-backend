'use server';

import { createClient } from '@/lib/supabase/server';
import { requireUser } from '@/lib/auth';
import { revalidatePath } from 'next/cache';

export async function searchCustomers(query: string, limit = 20) {
  const supabase = await createClient();
  const q = query.trim();

  let queryBuilder = supabase
    .from('customers')
    .select('id, name, phone, total_purchases, created_at')
    .order('total_purchases', { ascending: false })
    .limit(limit);

  if (q.length > 0) {
    queryBuilder = queryBuilder.or(`name.ilike.%${q}%,phone.ilike.%${q}%`);
  }

  const { data, error } = await queryBuilder;
  if (error) return [];
  return data ?? [];
}

export async function getCustomer(id: string) {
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
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('customers')
    .insert({
      name: input.name,
      phone: input.phone || null,
      notes: input.notes || null,
    })
    .select()
    .single();

  if (error) return { error: error.message };
  return { success: true, customer: data };
}

export async function updateCustomer(id: string, input: { name?: string; phone?: string; notes?: string }) {
  const supabase = await createClient();
  const { error } = await supabase
    .from('customers')
    .update({
      name: input.name,
      phone: input.phone || null,
      notes: input.notes || null,
    })
    .eq('id', id);

  if (error) return { error: error.message };
  revalidatePath('/customers');
  return { success: true };
}