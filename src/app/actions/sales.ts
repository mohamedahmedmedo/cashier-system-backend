'use server';

import { createClient } from '@/lib/supabase/server';
import { requireUser } from '@/lib/auth';
import { revalidatePath } from 'next/cache';
import { sendTelegramNotification } from '@/lib/telegram';
import { sanitizeHtml } from '@/lib/rate-limit';
import { nanoid } from 'nanoid';

export interface CartItem {
  product_id: string;
  quantity: number;
  unit_price: number;
  discount: number;
  name: string;
  barcode: string;
}

export async function lookupProductByBarcode(barcode: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('products')
    .select('id, sku, barcode, name, price, stock, is_active')
    .eq('barcode', barcode.trim())
    .eq('is_active', true)
    .maybeSingle();

  if (error || !data) return null;
  return data;
}

export async function searchProducts(query: string, limit = 20) {
  const supabase = await createClient();
  const q = query.trim().slice(0, 100);

  let queryBuilder = supabase
    .from('products')
    .select('id, sku, barcode, name, price, stock, is_active')
    .eq('is_active', true)
    .limit(Math.min(limit, 50));

  if (q.length > 0) {
    // Strip PostgREST or-filter special chars to prevent filter injection
    const safe = q.replace(/[,()]/g, '');
    queryBuilder = queryBuilder.or(`name.ilike.%${safe}%,barcode.ilike.%${safe}%,sku.ilike.%${safe}%`);
  } else {
    queryBuilder = queryBuilder.order('name', { ascending: true });
  }

  const { data, error } = await queryBuilder;
  if (error) return [];
  return data ?? [];
}

export async function createSale(input: {
  shift_id: string;
  customer_id: string | null;
  items: { product_id: string; quantity: number; unit_price: number; discount: number }[];
  discount: number;
  paid: number;
  payment_method: 'cash' | 'card' | 'instapay' | 'credit';
}) {
  const user = await requireUser();
  const supabase = await createClient();
  const idempotencyKey = nanoid();

  const { data, error } = await supabase.rpc('create_sale', {
    p_shift_id: input.shift_id,
    p_user_id: user.id,
    p_customer_id: input.customer_id,
    p_items: input.items,
    p_discount: input.discount,
    p_tax: 0,
    p_paid: input.paid,
    p_payment_method: input.payment_method,
    p_idempotency_key: idempotencyKey,
  });

  if (error) {
    if (error.message.includes('INSUFFICIENT_STOCK')) {
      return { error: 'المخزون غير كافي' };
    }
    if (error.message.includes('INSUFFICIENT_PAYMENT')) {
      return { error: 'المبلغ المدفوع أقل من الإجمالي' };
    }
    if (error.message.includes('NO_OPEN_SHIFT_FOR_USER')) {
      return { error: 'لا يوجد شفت مفتوح' };
    }
    return { error: error.message };
  }

  sendTelegramNotification(
    `💰 <b>فاتورة جديدة</b>\n` +
    `رقم: <code>${sanitizeHtml(data.invoice_number)}</code>\n` +
    `الكاشير: ${sanitizeHtml(user.full_name)}\n` +
    `الإجمالي: ${Number(data.total).toFixed(2)} ج.م\n` +
    `المدفوع: ${Number(data.paid).toFixed(2)} ج.م\n` +
    `الباقي: ${Number(data.change_due).toFixed(2)} ج.م`,
    { type: 'sale' }
  ).catch(console.error);

  revalidatePath('/pos');
  revalidatePath('/shifts');
  return { success: true, sale: data };
}

export async function getRecentSales(limit = 10) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('sales')
    .select('id, invoice_number, total, payment_method, status, created_at, customer:customers(name)')
    .order('created_at', { ascending: false })
    .limit(limit);
  return data ?? [];
}