import 'server-only';
import { createServiceClient } from './supabase/service';

interface TelegramRecipient {
  chat_id: string;
  notify_on_sale: boolean;
  notify_on_return: boolean;
  notify_on_shift: boolean;
  notify_on_low_stock: boolean;
  notify_on_cash_variance: boolean;
}

/**
 * Send a message to all active admin telegram recipients.
 * Reads recipients from the database (telegram_recipients table — Phase 2).
 * Falls back to the SYSTEM_TELEGRAM_CHAT_ID env var if table is empty.
 *
 * Fire-and-forget — never throws.
 */
export async function sendTelegramNotification(
  message: string,
  options: {
    type?: 'sale' | 'return' | 'shift' | 'low_stock' | 'cash_variance';
    parseMode?: 'HTML' | 'MarkdownV2';
  } = {}
): Promise<void> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) {
    console.warn('[telegram] BOT_TOKEN not set, skipping notification');
    return;
  }

  try {
    const supabase = createServiceClient();

    // Try to get recipients from the DB
    const { data: recipients } = await supabase
      .from('telegram_recipients')
      .select('chat_id, notify_on_sale, notify_on_return, notify_on_shift, notify_on_low_stock, notify_on_cash_variance')
      .eq('is_active', true);

    let chatIds: string[] = [];

    if (recipients && recipients.length > 0) {
      chatIds = recipients
        .filter((r: TelegramRecipient) => {
          if (!options.type) return true;
          switch (options.type) {
            case 'sale': return r.notify_on_sale;
            case 'return': return r.notify_on_return;
            case 'shift': return r.notify_on_shift;
            case 'low_stock': return r.notify_on_low_stock;
            case 'cash_variance': return r.notify_on_cash_variance;
          }
        })
        .map(r => r.chat_id);
    } else if (process.env.SYSTEM_TELEGRAM_CHAT_ID) {
      chatIds = [process.env.SYSTEM_TELEGRAM_CHAT_ID];
    }

    if (chatIds.length === 0) return;

    await Promise.all(
      chatIds.map(chatId =>
        fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: message,
            parse_mode: options.parseMode || 'HTML',
            disable_web_page_preview: true,
          }),
        }).catch(err => console.error('[telegram] send failed', err))
      )
    );
  } catch (err) {
    console.error('[telegram] notification error', err);
  }
}

/**
 * Send a message to a specific chat (e.g. for OTP delivery).
 */
export async function sendTelegramMessage(
  chatId: string,
  message: string,
  options: { parseMode?: 'HTML' | 'MarkdownV2'; replyMarkup?: any } = {}
): Promise<boolean> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) return false;

  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
        parse_mode: options.parseMode || 'HTML',
        reply_markup: options.replyMarkup,
        disable_web_page_preview: true,
      }),
    });
    return res.ok;
  } catch (err) {
    console.error('[telegram] message failed', err);
    return false;
  }
}