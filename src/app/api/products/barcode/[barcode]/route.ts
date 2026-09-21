import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Get product by barcode (for offline cache hydration).
 * Public to authenticated users.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ barcode: string }> }
) {
  const supabase = await createClient();
  const { barcode } = await params;

  const { data, error } = await supabase
    .from('products')
    .select('id, sku, barcode, name, description, category_id, size, color, price, stock, min_stock, is_active')
    .eq('barcode', barcode)
    .eq('is_active', true)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data);
}