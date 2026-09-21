import { NextRequest, NextResponse } from 'next/server';
import { Bot } from 'grammy';
import { createServiceClient } from '@/lib/supabase/service';
import { sanitizeHtml, rateLimit, getClientIp } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Telegram webhook endpoint.
 *
 * Handles:
 *  - /start, /chatid → reply with chat_id for admin registration
 *  - callback_query → approve/reject return requests (admin only)
 */

const bot = new Bot(process.env.TELEGRAM_BOT_TOKEN || 'placeholder');

function verifySecret(req: NextRequest): boolean {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret) return true;
  const header = req.headers.get('x-telegram-bot-api-secret-token');
  if (!header) return false;
  if (header.length !== secret.length) return false;
  let mismatch = 0;
  for (let i = 0; i < header.length; i++) {
    mismatch |= header.charCodeAt(i) ^ secret.charCodeAt(i);
  }
  return mismatch === 0;
}

bot.command('start', async (ctx) => {
  if (!ctx.chat) return;
  const chatId = ctx.chat.id;
  await ctx.reply(
    `👋 أهلاً بيك في بوت نظام الكاشير!\n\n` +
    `رقم المحادثة بتاعك:\n<code>${chatId}</code>\n\n` +
    `انسخ الرقم وابعته للأدمن عشان يربطه بحسابك في النظام.`,
    { parse_mode: 'HTML' }
  );
});

bot.command('chatid', async (ctx) => {
  if (!ctx.chat) return;
  await ctx.reply(`Chat ID: <code>${ctx.chat.id}</code>`, { parse_mode: 'HTML' });
});

bot.command('status', async (ctx) => {
  const service = createServiceClient();

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const { count: pendingReturns } = await service
    .from('returns')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'pending');

  const { data: openShifts } = await service
    .from('shifts')
    .select('opening_cash, user:users(full_name)')
    .eq('status', 'open');

  await ctx.reply(
    `📊 <b>حالة النظام</b>\n\n` +
    `طلبات استرجاع معلقة: ${pendingReturns ?? 0}\n` +
    `شيفتات مفتوحة: ${openShifts?.length ?? 0}\n` +
    (openShifts && openShifts.length > 0
      ? '\n' + openShifts.map((s: any) =>
          `• ${sanitizeHtml(s.user?.full_name ?? '?')}: ${Number(s.opening_cash).toFixed(2)} ج.م`
        ).join('\n')
      : ''),
    { parse_mode: 'HTML' }
  );
});

// Callback queries for return approval
bot.on('callback_query:data', async (ctx) => {
  const data = ctx.callbackQuery.data;
  const [action, returnId] = data.split(':');

  if (!returnId) {
    await ctx.answerCallbackQuery('Invalid callback');
    return;
  }

  const service = createServiceClient();

  if (action === 'approve_return') {
    if (!ctx.chat) {
      await ctx.answerCallbackQuery('No chat context');
      return;
    }

    // Generate OTP for this return
    const { data: otpCode, error } = await service.rpc('generate_return_otp', {
      p_return_id: returnId,
      p_created_by_chat_id: String(ctx.chat.id),
    });

    if (error || !otpCode) {
      await ctx.answerCallbackQuery('❌ فشل توليد الكود');
      await ctx.editMessageText(`❌ فشل توليد كود الـ OTP: ${error?.message ?? 'unknown'}`);
      return;
    }

    // Get the return info to send the OTP to the cashier
    const { data: returnInfo } = await service
      .from('returns')
      .select(`
        return_number, refund_amount, user_id,
        user:users(telegram_chat_id, full_name)
      `)
      .eq('id', returnId)
      .single();

    // Send OTP to cashier if they have telegram linked
    if (returnInfo && (returnInfo as any).user?.telegram_chat_id) {
      const cashierChat = (returnInfo as any).user.telegram_chat_id;
      await ctx.api.sendMessage(
        cashierChat,
        `🔐 <b>كود التحقق للاسترجاع</b>\n\n` +
        `رقم الطلب: <code>${(returnInfo as any).return_number}</code>\n` +
        `المبلغ: <b>${Number((returnInfo as any).refund_amount).toFixed(2)} ج.م</b>\n\n` +
        `كود الـ OTP:\n<code>${otpCode}</code>\n\n` +
        `⏰ الكود صالح لمدة 5 دقائق`,
        { parse_mode: 'HTML' }
      );
    }

    await ctx.answerCallbackQuery('✅ تم توليد الكود وإرساله للكاشير');
    await ctx.editMessageText(
      `✅ <b>تمت الموافقة</b>\n\n` +
      `رقم الطلب: <code>${(returnInfo as any)?.return_number ?? returnId.substring(0, 8)}</code>\n` +
      `الكود اتبعت للكاشير على التليجرام (صالح 5 دقائق)`,
      { parse_mode: 'HTML' }
    );

  } else if (action === 'reject_return') {
    if (!ctx.chat) {
      await ctx.answerCallbackQuery('No chat context');
      return;
    }
    // Get admin user (the one who pressed the button)
    const adminChatId = String(ctx.chat.id);

    // Find admin user by chat_id
    const { data: adminUser } = await service
      .from('users')
      .select('id, full_name')
      .eq('telegram_chat_id', adminChatId)
      .maybeSingle();

    if (!adminUser) {
      await ctx.answerCallbackQuery('❌ حسابك مش مربوط بالنظام');
      return;
    }

    const { error } = await service.rpc('reject_return', {
      p_return_id: returnId,
      p_rejected_by: adminUser.id,
    });

    if (error) {
      await ctx.answerCallbackQuery('❌ فشل الرفض');
      return;
    }

    await ctx.answerCallbackQuery('❌ تم الرفض');
    await ctx.editMessageText(`❌ <b>تم رفض الاسترجاع</b>`, { parse_mode: 'HTML' });

    // Notify cashier
    const { data: returnInfo } = await service
      .from('returns')
      .select(`
        return_number, user_id,
        user:users(telegram_chat_id)
      `)
      .eq('id', returnId)
      .single();

    if (returnInfo && (returnInfo as any).user?.telegram_chat_id) {
      await ctx.api.sendMessage(
        (returnInfo as any).user.telegram_chat_id,
        `❌ <b>تم رفض طلب الاسترجاع</b>\nرقم: <code>${(returnInfo as any).return_number}</code>`,
        { parse_mode: 'HTML' }
      );
    }
  }
});

export async function POST(req: NextRequest) {
  if (!verifySecret(req)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  // Rate limit: 100 updates per IP per minute (bot re-delivery is rare)
  const ip = getClientIp(req.headers);
  if (!rateLimit(`tg:${ip}`, { limit: 100, windowMs: 60_000 })) {
    return NextResponse.json({ error: 'too many requests' }, { status: 429 });
  }

  // Hard cap body size by streaming and aborting early. Reading into memory
  // unconditionally would itself be a memory-DoS vector.
  const MAX_BYTES = 16_000;
  const reader = req.body?.getReader();
  if (!reader) {
    return NextResponse.json({ error: 'no body' }, { status: 400 });
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) {
        await reader.cancel();
        return NextResponse.json({ error: 'payload too large' }, { status: 413 });
      }
      chunks.push(value);
    }
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
  const raw = new TextDecoder().decode(Buffer.concat(chunks));

  try {
    const update = JSON.parse(raw);
    await bot.handleUpdate(update);
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error('[telegram webhook] error', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    status: 'telegram webhook endpoint',
    bot_configured: !!process.env.TELEGRAM_BOT_TOKEN,
  });
}