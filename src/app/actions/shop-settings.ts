'use server';

import { createClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { revalidatePath } from 'next/cache';

export interface ShopSettings {
  shop_name: string;
  shop_phone: string;
  receipt_footer?: string;
}

/**
 * Save shop settings (name, phone, receipt footer) into system_config.
 * Admin only.
 */
export async function saveShopSettings(input: ShopSettings) {
  await requireAdmin();
  const supabase = await createClient();

  const shop_name = String(input.shop_name ?? '').trim().slice(0, 100);
  const shop_phone = String(input.shop_phone ?? '').trim().slice(0, 30);
  const receipt_footer = String(input.receipt_footer ?? '').trim().slice(0, 200);

  if (!shop_name) {
    return { error: 'اسم المحل مطلوب' };
  }

  const entries: [string, string][] = [
    ['shop_name', shop_name],
    ['shop_phone', shop_phone],
    ['receipt_footer', receipt_footer],
  ];

  for (const [key, value] of entries) {
    const { error } = await supabase
      .from('system_config')
      .upsert({
        key,
        value: JSON.stringify(value),
        updated_at: new Date().toISOString(),
      }, { onConflict: 'key' });

    if (error) return { error: error.message };
  }

  revalidatePath('/settings');
  revalidatePath('/pos');
  return { success: true };
}

/**
 * Load shop settings. Any authenticated user (needed by cashiers to print).
 * Returns defaults if not configured.
 */
export async function getShopSettings(): Promise<ShopSettings> {
  const supabase = await createClient();

  const { data } = await supabase
    .from('system_config')
    .select('key, value')
    .in('key', ['shop_name', 'shop_phone', 'receipt_footer']);

  const map = new Map<string, string>();
  (data ?? []).forEach((row: { key: string; value: unknown }) => {
    try {
      // value is jsonb — could be a JSON string
      const v = typeof row.value === 'string' ? JSON.parse(row.value) : String(row.value ?? '');
      map.set(row.key, v);
    } catch {
      map.set(row.key, String(row.value ?? ''));
    }
  });

  return {
    shop_name: map.get('shop_name') ?? 'المحل',
    shop_phone: map.get('shop_phone') ?? '',
    receipt_footer: map.get('receipt_footer') ?? '',
  };
}