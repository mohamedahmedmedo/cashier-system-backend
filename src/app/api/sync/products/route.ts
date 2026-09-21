import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Return all active products for offline caching.
 * Should be called periodically (every 5 min) to keep client cache fresh.
 */
export async function GET() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('products')
    .select('id, sku, barcode, name, description, category_id, size, color, price, stock, min_stock, is_active')
    .eq('is_active', true)
    .order('name');

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data ?? []);
}