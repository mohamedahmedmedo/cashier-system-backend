import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/service';
import { rateLimit, getClientIp } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Sync endpoint — accepts a batch of queued operations and replays them.
 *
 * Each operation has:
 *  - id: idempotency_key (UUID)
 *  - type: 'sale.create' | 'shift.open' | 'shift.close' | ...
 *  - payload: operation-specific
 *
 * Server-side:
 *  - Looks up by idempotency_key (in sales.idempotency_key, or returns existing)
 *  - If duplicate → returns cached result
 *  - Otherwise → executes and persists
 *  - Returns status: synced | conflict | failed
 */

interface QueuedOp {
  id: string;
  type: string;
  payload: any;
  created_at: number;
}

interface OpResult {
  id: string;
  status: 'synced' | 'conflict' | 'failed';
  server_response?: any;
  error?: string;
}

export async function POST(req: NextRequest) {
  try {
    // Rate limit: 30 sync calls per IP per minute
    const ip = getClientIp(req.headers);
    if (!rateLimit(`sync:${ip}`, { limit: 30, windowMs: 60_000 })) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }

    // Streaming body limit: abort as soon as we exceed the cap to prevent
    // memory exhaustion attacks via huge payloads with no Content-Length.
    const MAX_BYTES = 1_000_000;
    const reader = req.body?.getReader();
    if (!reader) {
      return NextResponse.json({ error: 'No body' }, { status: 400 });
    }
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) {
        await reader.cancel();
        return NextResponse.json({ error: 'Payload too large' }, { status: 413 });
      }
      chunks.push(value);
    }
    const body = JSON.parse(Buffer.concat(chunks).toString('utf-8'));
    const operations: QueuedOp[] = body.operations ?? [];

    if (!Array.isArray(operations) || operations.length === 0) {
      return NextResponse.json({ error: 'No operations' }, { status: 400 });
    }

    if (operations.length > 100) {
      return NextResponse.json({ error: 'Batch too large' }, { status: 413 });
    }

    const supabase = createServiceClient();
    const results: OpResult[] = [];

    for (const op of operations) {
      try {
        const result = await executeOperation(supabase, op);
        results.push({ id: op.id, ...result });
      } catch (err: any) {
        results.push({
          id: op.id,
          status: 'failed',
          error: err.message ?? 'Unknown error',
        });
      }
    }

    // Get updated products for client cache
    const { data: products } = await supabase
      .from('products')
      .select('id, sku, barcode, name, description, category_id, size, color, price, stock, min_stock, is_active')
      .eq('is_active', true);

    return NextResponse.json({
      results,
      product_updates: products ?? [],
    });
  } catch (err: any) {
    console.error('[api/sync] error', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

async function executeOperation(supabase: any, op: QueuedOp): Promise<{ status: 'synced' | 'conflict' | 'failed'; server_response?: any; error?: string }> {
  switch (op.type) {
    case 'sale.create': {
      const { shift_id, user_id, customer_id, items, discount, paid, payment_method } = op.payload;

      // Idempotency: check existing sale with this key
      const { data: existing } = await supabase
        .from('sales')
        .select('*')
        .eq('idempotency_key', op.id)
        .maybeSingle();

      if (existing) {
        return { status: 'synced', server_response: existing };
      }

      // ── Price integrity: enforce DB prices (client payload is untrusted) ──
      const rawItems: any[] = Array.isArray(items) ? items : [];
      const productIds = [...new Set(rawItems.map(i => String(i.product_id)))];
      const { data: productsData } = await supabase
        .from('products')
        .select('id, price, is_active')
        .in('id', productIds);

      const priceMap = new Map<string, { id: string; price: number; is_active: boolean }>(
        (productsData ?? []).map((p: any) => [String(p.id), { id: String(p.id), price: Number(p.price), is_active: !!p.is_active }])
      );

      const validatedItems = [];
      for (const item of rawItems) {
        const product = priceMap.get(String(item.product_id));
        if (!product || !product.is_active) {
          return { status: 'failed', error: 'منتج غير موجود أو مشطوف' };
        }
        validatedItems.push({
          product_id: String(item.product_id),
          quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
          unit_price: Number(product.price), // server decides, client ignored
          discount: Math.max(0, Number(item.discount) || 0),
        });
      }

      const computedSubtotal = validatedItems.reduce(
        (sum: number, i: any) => sum + (i.unit_price * i.quantity - i.discount), 0
      );
      const safeDiscount = Math.min(
        Math.max(0, Number(discount) || 0),
        Math.max(0, computedSubtotal)
      );

      // Execute
      const { data, error } = await supabase.rpc('create_sale', {
        p_shift_id: shift_id,
        p_user_id: user_id,
        p_customer_id: customer_id ?? null,
        p_items: validatedItems,
        p_discount: safeDiscount,
        p_tax: 0,
        p_paid: Math.max(0, Number(paid) || 0),
        p_payment_method: payment_method ?? 'cash',
        p_idempotency_key: op.id,
      });

      if (error) {
        if (error.message.includes('INSUFFICIENT_STOCK')) {
          return {
            status: 'conflict',
            error: 'المخزون غير كافي على السيرفر. أعد البيع من فضلك.',
            server_response: { conflict: true, type: 'insufficient_stock' },
          };
        }
        if (error.message.includes('NO_OPEN_SHIFT_FOR_USER')) {
          return {
            status: 'conflict',
            error: 'الشفت اتقفل من جهاز تاني.',
            server_response: { conflict: true, type: 'no_shift' },
          };
        }
        return { status: 'failed', error: error.message };
      }

      return { status: 'synced', server_response: data };
    }

    case 'shift.open': {
      const { user_id, device_id, opening_cash } = op.payload;

      // Check if shift already exists
      const { data: existing } = await supabase
        .from('shifts')
        .select('*')
        .eq('user_id', user_id)
        .eq('device_id', device_id)
        .eq('status', 'open')
        .maybeSingle();

      if (existing) {
        return { status: 'synced', server_response: existing };
      }

      const { data, error } = await supabase.rpc('open_shift', {
        p_user_id: user_id,
        p_device_id: device_id,
        p_opening_cash: opening_cash,
      });

      if (error) {
        return { status: 'failed', error: error.message };
      }

      // Clock in
      await supabase.rpc('record_clock_in', {
        p_user_id: user_id,
        p_shift_id: data.id,
        p_actual_in: new Date(op.created_at).toISOString(),
      });

      return { status: 'synced', server_response: data };
    }

    case 'shift.close': {
      const { shift_id, user_id, closing_cash_actual, notes } = op.payload;

      const { data, error } = await supabase.rpc('close_shift', {
        p_shift_id: shift_id,
        p_closing_cash_actual: closing_cash_actual,
        p_notes: notes ?? null,
      });

      if (error) {
        return { status: 'failed', error: error.message };
      }

      // Clock out
      await supabase.rpc('record_clock_out', {
        p_user_id: user_id,
        p_actual_out: new Date(op.created_at).toISOString(),
      });

      return { status: 'synced', server_response: data };
    }

    case 'customer.create': {
      const { name, phone, notes } = op.payload;

      // Check if customer with this phone exists
      if (phone) {
        const { data: existing } = await supabase
          .from('customers')
          .select('*')
          .eq('phone', phone)
          .maybeSingle();

        if (existing) {
          return { status: 'synced', server_response: existing };
        }
      }

      const { data, error } = await supabase
        .from('customers')
        .insert({ name, phone, notes })
        .select()
        .single();

      if (error) return { status: 'failed', error: error.message };

      return { status: 'synced', server_response: data };
    }

    default:
      return { status: 'failed', error: `Unknown op type: ${op.type}` };
  }
}

export async function GET() {
  return NextResponse.json({ status: 'sync endpoint', version: 1 });
}