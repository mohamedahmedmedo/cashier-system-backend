'use server';

import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { requireUser } from '@/lib/auth';
import { revalidatePath } from 'next/cache';
import { sendTelegramNotification, sendTelegramMessage } from '@/lib/telegram';
import { normalizeJoinedFields, normalizeJoinedFieldsSingle } from '@/lib/supabase/normalize';
import { sanitizeHtml } from '@/lib/rate-limit';

export interface SaleForReturn {
  id: string;
  invoice_number: string;
  total: number;
  paid: number;
  change_due: number;
  status: string;
  created_at: string;
  customer: { id: string; name: string; phone: string } | null;
  user: { full_name: string } | null;
  items: SaleItemForReturn[];
}

export interface SaleItemForReturn {
  id: string;
  quantity: number;
  unit_price: number;
  discount: number;
  line_total: number;
  returned_quantity: number;
  available_quantity: number;
  product: { id: string; name: string; barcode: string; sku: string; price: number } | null;
}

export async function getSaleForReturn(invoiceNumber: string): Promise<SaleForReturn | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('sales')
    .select(`
      id, invoice_number, total, paid, change_due, status, created_at,
      customer:customers(id, name, phone),
      user:users(full_name),
      items:sale_items(
        id, quantity, unit_price, discount, line_total,
        product:products(id, name, barcode, sku, price, stock)
      )
    `)
    .eq('invoice_number', invoiceNumber.trim())
    .maybeSingle();

  if (error || !data) return null;

  const normalized = normalizeJoinedFieldsSingle(data as Record<string, any>);

  // Get already-returned quantities
  const rawItems = Array.isArray(normalized?.items) ? normalized.items : [];
  const itemIds = rawItems.map((i: any) => i.id);
  const returnedMap = new Map<string, number>();
  if (itemIds.length > 0) {
    const { data: returned } = await supabase
      .from('return_items')
      .select('sale_item_id, quantity')
      .in('sale_item_id', itemIds);

    (returned ?? []).forEach((r: any) => {
      returnedMap.set(r.sale_item_id, (returnedMap.get(r.sale_item_id) ?? 0) + r.quantity);
    });
  }

  const items: SaleItemForReturn[] = rawItems.map((i: any) => {
    const product = Array.isArray(i.product) ? (i.product[0] ?? null) : (i.product ?? null);
    const returnedQty = returnedMap.get(i.id) ?? 0;
    return {
      id: i.id,
      quantity: Number(i.quantity),
      unit_price: Number(i.unit_price),
      discount: Number(i.discount),
      line_total: Number(i.line_total),
      returned_quantity: returnedQty,
      available_quantity: Number(i.quantity) - returnedQty,
      product,
    };
  });

  return {
    id: normalized?.id as string,
    invoice_number: normalized?.invoice_number as string,
    total: Number(normalized?.total),
    paid: Number(normalized?.paid),
    change_due: Number(normalized?.change_due),
    status: normalized?.status as string,
    created_at: normalized?.created_at as string,
    customer: (Array.isArray(normalized?.customer) ? normalized.customer[0] ?? null : (normalized?.customer ?? null)) as SaleForReturn['customer'],
    user: (Array.isArray(normalized?.user) ? normalized.user[0] ?? null : (normalized?.user ?? null)) as SaleForReturn['user'],
    items,
  };
}

export async function createReturnRequest(input: {
  sale_id: string;
  return_type: 'refund' | 'exchange';
  items: { sale_item_id: string; quantity: number }[];
  reason?: string;
}) {
  const user = await requireUser();
  const supabase = await createClient();

  // Get current open shift
  const { data: shift } = await supabase
    .from('shifts')
    .select('id')
    .eq('user_id', user.id)
    .eq('status', 'open')
    .maybeSingle();

  if (!shift) {
    return { error: 'لازم يكون عندك شفت مفتوح' };
  }

  const { data, error } = await supabase.rpc('create_return', {
    p_original_sale_id: input.sale_id,
    p_shift_id: shift.id,
    p_user_id: user.id,
    p_return_type: input.return_type,
    p_items: input.items,
    p_reason: input.reason ?? null,
  });

  if (error) {
    const msg = error.message;
    if (msg.includes('RETURN_WINDOW_EXPIRED')) {
      return { error: 'فاتورة قديمة - لا يمكن الاسترجاع بعد 14 يوم' };
    }
    if (msg.includes('SALE_ALREADY_FULLY_RETURNED')) {
      return { error: 'الفاتورة دي اترجعت بالكامل' };
    }
    if (msg.includes('RETURN_EXCEEDS_ORIGINAL_QUANTITY')) {
      return { error: 'الكمية المرتجعة أكبر من المشتراة' };
    }
    if (msg.includes('SALE_ITEM_NOT_FOUND')) {
      return { error: 'منتج غير موجود في الفاتورة' };
    }
    return { error: msg };
  }

  // Get admin telegram chat_ids to notify
  const service = createServiceClient();
  const { data: recipients } = await service
    .from('telegram_recipients')
    .select('chat_id, user_id')
    .eq('is_active', true)
    .eq('notify_on_return', true);

  const refund = Number(data.refund_amount);
  const typeLabel = input.return_type === 'refund' ? 'استرجاع نقدي' : 'استبدال';

  if (recipients && recipients.length > 0) {
    const keyboard = {
      inline_keyboard: [
        [
          { text: '✅ موافقة وإرسال OTP', callback_data: `approve_return:${data.id}` },
          { text: '❌ رفض', callback_data: `reject_return:${data.id}` },
        ],
      ],
    };

await Promise.all(
      recipients.map(r =>
        sendTelegramMessage(
          r.chat_id,
          `🔄 <b>طلب ${typeLabel}</b>\n\n` +
          `رقم: <code>${sanitizeHtml(data.return_number)}</code>\n` +
          `الفاتورة الأصلية: <code>${sanitizeHtml(input.sale_id.substring(0, 8))}</code>\n` +
          `الكاشير: ${sanitizeHtml(user.full_name)}\n` +
          `المبلغ: <b>${refund.toFixed(2)} ج.م</b>\n` +
          `${input.reason ? `السبب: ${sanitizeHtml(input.reason)}\n` : ''}` +
          `\nاختار إجراء:`,
          { replyMarkup: keyboard }
        )
      )
    );
  } else {
    // fallback: general notification
    sendTelegramNotification(
      `🔄 طلب ${typeLabel}\n${sanitizeHtml(data.return_number)}\nالمبلغ: ${refund.toFixed(2)} ج.م`,
      { type: 'return' }
    ).catch(console.error);
  }

  revalidatePath('/returns');
  return { success: true, return: data };
}

export async function confirmReturn(returnId: string, otpCode: string) {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('approve_return', {
    p_return_id: returnId,
    p_otp_code: otpCode,
    p_approved_by: user.id,
  });

  if (error) {
    if (error.message.includes('INVALID_OR_EXPIRED_OTP')) {
      return { error: 'كود OTP غير صحيح أو انتهت صلاحيته' };
    }
    if (error.message.includes('RETURN_NOT_PENDING')) {
      return { error: 'الطلب ده اتعالج بالفعل' };
    }
    return { error: error.message };
  }

  sendTelegramNotification(
    `✅ تم تنفيذ استرجاع\n${sanitizeHtml(data.return_number)}\nالمبلغ: ${Number(data.refund_amount).toFixed(2)} ج.م\nبواسطة: ${sanitizeHtml(user.full_name)}`,
    { type: 'return' }
  ).catch(console.error);

  revalidatePath('/returns');
  return { success: true, return: data };
}

export async function rejectReturn(returnId: string, reason?: string) {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('reject_return', {
    p_return_id: returnId,
    p_rejected_by: user.id,
    p_reason: reason ?? null,
  });

  if (error) return { error: error.message };

  sendTelegramNotification(
    `❌ تم رفض استرجاع\n${sanitizeHtml(data.return_number)}\nبواسطة: ${sanitizeHtml(user.full_name)}`,
    { type: 'return' }
  ).catch(console.error);

  revalidatePath('/returns');
  return { success: true, return: data };
}

export async function listReturns(filters: {
  status?: 'pending' | 'approved' | 'rejected' | 'completed' | 'cancelled';
  user_id?: string;
  limit?: number;
} = {}) {
  const supabase = await createClient();
  let q = supabase
    .from('returns')
    .select(`
      id, return_number, return_type, refund_amount, status, reason, created_at, approved_at,
      original_sale_id, user_id,
      user:users(full_name),
      approved_by_user:users!returns_approved_by_fkey(full_name),
      original:sales!returns_original_sale_id_fkey(invoice_number, total)
    `)
    .order('created_at', { ascending: false })
    .limit(filters.limit ?? 50);

  if (filters.status) q = q.eq('status', filters.status);

  const { data, error } = await q;
  if (error) return [];
  return normalizeJoinedFields(data);
}