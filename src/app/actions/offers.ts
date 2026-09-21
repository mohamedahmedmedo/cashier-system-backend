'use server';

import { createClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { revalidatePath } from 'next/cache';

export interface OfferInput {
  name: string;
  description?: string;
  type: 'percentage' | 'fixed_amount' | 'buy_x_get_y';
  value: number;
  min_quantity?: number;
  free_quantity?: number;
  applies_to?: 'cart' | 'product' | 'category';
  valid_from?: string | null;
  valid_to?: string | null;
  valid_days?: number[] | null;
  valid_time_from?: string | null;
  valid_time_to?: string | null;
  min_cart_total?: number;
  max_discount?: number | null;
  priority?: number;
  product_ids?: string[];
  category_ids?: string[];
}

export async function listOffers(includeInactive = false) {
  const supabase = await createClient();
  let q = supabase
    .from('offers')
    .select(`
      id, name, description, type, value, min_quantity, free_quantity,
      applies_to, valid_from, valid_to, valid_days, valid_time_from, valid_time_to,
      min_cart_total, max_discount, priority, is_active, created_at,
      targets:offer_targets(product_id, category_id)
    `)
    .order('priority', { ascending: false })
    .order('created_at', { ascending: false });

  if (!includeInactive) q = q.eq('is_active', true);

  const { data, error } = await q;
  if (error) return [];
  return data ?? [];
}

export async function getOffer(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('offers')
    .select(`
      *, targets:offer_targets(product_id, category_id)
    `)
    .eq('id', id)
    .maybeSingle();
  if (error) return null;
  return data;
}

export async function createOffer(input: OfferInput) {
  await requireAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('offers')
    .insert({
      name: input.name,
      description: input.description ?? null,
      type: input.type,
      value: input.value,
      min_quantity: input.min_quantity ?? 1,
      free_quantity: input.free_quantity ?? 0,
      applies_to: input.applies_to ?? 'cart',
      valid_from: input.valid_from ?? null,
      valid_to: input.valid_to ?? null,
      valid_days: input.valid_days ?? null,
      valid_time_from: input.valid_time_from ?? null,
      valid_time_to: input.valid_time_to ?? null,
      min_cart_total: input.min_cart_total ?? 0,
      max_discount: input.max_discount ?? null,
      priority: input.priority ?? 0,
    })
    .select()
    .single();

  if (error) return { error: error.message };

  // Insert targets
  const targets: any[] = [];
  (input.product_ids ?? []).forEach(pid => targets.push({ offer_id: data.id, product_id: pid }));
  (input.category_ids ?? []).forEach(cid => targets.push({ offer_id: data.id, category_id: cid }));
  if (targets.length > 0) {
    await supabase.from('offer_targets').insert(targets);
  }

  revalidatePath('/offers');
  return { success: true, offer: data };
}

export async function updateOffer(id: string, input: Partial<OfferInput>) {
  await requireAdmin();
  const supabase = await createClient();

  const { error } = await supabase
    .from('offers')
    .update({
      name: input.name,
      description: input.description ?? null,
      type: input.type,
      value: input.value,
      min_quantity: input.min_quantity ?? 1,
      free_quantity: input.free_quantity ?? 0,
      applies_to: input.applies_to ?? 'cart',
      valid_from: input.valid_from ?? null,
      valid_to: input.valid_to ?? null,
      valid_days: input.valid_days ?? null,
      valid_time_from: input.valid_time_from ?? null,
      valid_time_to: input.valid_time_to ?? null,
      min_cart_total: input.min_cart_total ?? 0,
      max_discount: input.max_discount ?? null,
      priority: input.priority ?? 0,
    })
    .eq('id', id);

  if (error) return { error: error.message };

  // Replace targets
  await supabase.from('offer_targets').delete().eq('offer_id', id);
  const targets: any[] = [];
  (input.product_ids ?? []).forEach(pid => targets.push({ offer_id: id, product_id: pid }));
  (input.category_ids ?? []).forEach(cid => targets.push({ offer_id: id, category_id: cid }));
  if (targets.length > 0) {
    await supabase.from('offer_targets').insert(targets);
  }

  revalidatePath('/offers');
  return { success: true };
}

export async function toggleOfferActive(id: string, isActive: boolean) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase
    .from('offers')
    .update({ is_active: isActive })
    .eq('id', id);
  if (error) return { error: error.message };
  revalidatePath('/offers');
  return { success: true };
}

export async function deleteOffer(id: string) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from('offers').delete().eq('id', id);
  if (error) return { error: error.message };
  revalidatePath('/offers');
  return { success: true };
}

/**
 * Compute applicable offer for current cart in POS
 */
export async function computeCartOffer(items: { product_id: string; quantity: number; unit_price: number }[]) {
  const supabase = await createClient();
  const subtotal = items.reduce((sum, i) => sum + i.unit_price * i.quantity, 0);

  // enrich items with category_id
  const productIds = [...new Set(items.map(i => i.product_id))];
  const { data: products } = await supabase
    .from('products')
    .select('id, category_id')
    .in('id', productIds);

  const categoryMap = new Map<string, string | null>();
  (products ?? []).forEach((p: any) => categoryMap.set(p.id, p.category_id));

  const enrichedItems = items.map(i => ({
    product_id: i.product_id,
    category_id: categoryMap.get(i.product_id) ?? null,
    quantity: i.quantity,
    unit_price: i.unit_price,
  }));

  const { data, error } = await supabase.rpc('compute_offer_discount', {
    p_user_id: null,
    p_items: enrichedItems,
    p_cart_subtotal: subtotal,
  });

  if (error || !data || data.length === 0) return null;
  return data[0];
}