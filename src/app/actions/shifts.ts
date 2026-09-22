'use server';

import { createClient } from '@/lib/supabase/server';
import { requireUser } from '@/lib/auth';
import { revalidatePath } from 'next/cache';
import { sendTelegramNotification } from '@/lib/telegram';
import { sanitizeHtml } from '@/lib/rate-limit';

export interface ActiveShift {
  id: string;
  user_id: string;
  opened_at: string;
  opening_cash: number;
  device_id: string;
}

export async function getActiveShift(): Promise<ActiveShift | null> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data } = await supabase
    .from('shifts')
    .select('*')
    .eq('user_id', user.id)
    .eq('status', 'open')
    .maybeSingle();

  return data;
}

export async function openShift(formData: FormData) {
  const user = await requireUser();
  const supabase = await createClient();
  const openingCash = parseFloat(String(formData.get('opening_cash') ?? '0'));
  const deviceId = String(formData.get('device_id') ?? 'unknown');

  if (isNaN(openingCash) || openingCash < 0) {
    return { error: 'مبلغ غير صحيح' };
  }

  const { data, error } = await supabase.rpc('open_shift', {
    p_user_id: user.id,
    p_device_id: deviceId,
    p_opening_cash: openingCash,
  });

  if (error) {
    if (error.message.includes('USER_ALREADY_HAS_OPEN_SHIFT')) {
      return { error: 'لديك شفت مفتوح بالفعل' };
    }
    return { error: error.message };
  }

  // Auto-record attendance (clock in)
  await supabase.rpc('record_clock_in', {
    p_user_id: user.id,
    p_shift_id: data.id,
    p_actual_in: new Date().toISOString(),
  });

  // Telegram notification (fire-and-forget)
  sendTelegramNotification(
    `🟢 <b>فتح شفت</b>\n` +
    `الموظف: ${sanitizeHtml(user.full_name)}\n` +
    `النقدية في الدرج: ${openingCash.toFixed(2)} ج.م`
  ).catch(console.error);

  revalidatePath('/', 'layout');
  return { success: true, shift: data };
}

export async function closeShift(formData: FormData) {
  const user = await requireUser();
  const supabase = await createClient();
  const closingCash = parseFloat(String(formData.get('closing_cash') ?? '0'));
  const notes = String(formData.get('notes') ?? '');

  if (isNaN(closingCash) || closingCash < 0) {
    return { error: 'مبلغ غير صحيح' };
  }

  const activeShift = await getActiveShift();
  if (!activeShift) {
    return { error: 'لا يوجد شفت مفتوح' };
  }

  const { data, error } = await supabase.rpc('close_shift', {
    p_shift_id: activeShift.id,
    p_closing_cash_actual: closingCash,
    p_notes: notes || null,
  });

  if (error) {
    return { error: error.message };
  }

  // Auto-record clock out
  await supabase.rpc('record_clock_out', {
    p_user_id: user.id,
    p_actual_out: new Date().toISOString(),
  });

  const variance = Number(data.closing_cash_difference);
  const varianceEmoji = variance === 0 ? '✅' : variance > 0 ? '📈' : '📉';
  const varianceText = variance === 0
    ? 'مطابق'
    : variance > 0
      ? `زيادة ${Math.abs(variance).toFixed(2)} ج.م`
      : `عجز ${Math.abs(variance).toFixed(2)} ج.م`;

  sendTelegramNotification(
    `🔴 <b>تقفيل شفت</b>\n` +
    `الموظف: ${sanitizeHtml(user.full_name)}\n` +
    `المبيعات: ${Number(data.total_sales).toFixed(2)} ج.م\n` +
    `النقدية المتوقعة: ${Number(data.closing_cash_expected).toFixed(2)} ج.م\n` +
    `النقدية الفعلية: ${closingCash.toFixed(2)} ج.م\n` +
    `${varianceEmoji} ${varianceText}`
  ).catch(console.error);

  revalidatePath('/', 'layout');
  return { success: true, shift: data };
}