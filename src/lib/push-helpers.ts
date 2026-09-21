/**
 * Send push notifications to all active subscribers for a user.
 * Used alongside Telegram notifications — push is the fallback when Telegram is down.
 */

import 'server-only';
import { createServiceClient } from './supabase/service';
import { sendPushNotification } from './push';

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  type?: 'sale' | 'return' | 'shift' | 'low_stock' | 'cash_variance';
  user_ids?: string[]; // restrict to specific users (empty = all admins)
}

export async function sendPushToAdmins(payload: PushPayload): Promise<void> {
  try {
    const supabase = createServiceClient();

    // Get admins
    const { data: admins } = await supabase
      .from('users')
      .select('id')
      .in('role', ['admin', 'super_admin'])
      .eq('is_active', true);

    const adminIds = (admins ?? []).map(a => a.id);
    const targetIds = payload.user_ids ?? adminIds;

    if (targetIds.length === 0) return;

    // Get their push subscriptions
    const { data: subs } = await supabase
      .from('push_subscriptions')
      .select('endpoint, p256dh, auth, user_id')
      .in('user_id', targetIds)
      .eq('is_active', true);

    if (!subs || subs.length === 0) return;

    // Check preferences
    const { data: prefs } = await supabase
      .from('notification_preferences')
      .select('user_id, push_enabled, sale_notifications, return_notifications, shift_notifications, low_stock_notifications, cash_variance_notifications, quiet_hours_start, quiet_hours_end')
      .in('user_id', targetIds);

    const prefsMap = new Map<string, any>();
    (prefs ?? []).forEach(p => prefsMap.set(p.user_id, p));

    // Check quiet hours
    const now = new Date();
    const currentTime = now.toTimeString().slice(0, 5); // HH:MM

    const isInQuietHours = (prefs: any): boolean => {
      if (!prefs?.quiet_hours_start || !prefs?.quiet_hours_end) return false;
      return currentTime >= prefs.quiet_hours_start && currentTime <= prefs.quiet_hours_end;
    };

    const shouldNotify = (userId: string): boolean => {
      const p = prefsMap.get(userId);
      if (!p || !p.push_enabled) return false;
      if (isInQuietHours(p)) return false;
      if (payload.type) {
        const key = `${payload.type}_notifications`;
        if (p[key] === false) return false;
      }
      return true;
    };

    // Send to all eligible
    const sendPromises = subs
      .filter(s => shouldNotify(s.user_id))
      .map(s =>
        sendPushNotification(
          {
            endpoint: s.endpoint,
            keys: { p256dh: s.p256dh, auth: s.auth },
          },
          {
            title: payload.title,
            body: payload.body,
            url: payload.url,
            tag: payload.tag ?? payload.type,
          }
        ).then(success => {
          if (success) {
            // Update last_used_at
            return supabase
              .from('push_subscriptions')
              .update({ last_used_at: new Date().toISOString() })
              .eq('endpoint', s.endpoint);
          }
          return null;
        }).catch(() => null)
      );

    await Promise.allSettled(sendPromises);
  } catch (err) {
    console.error('[push] sendPushToAdmins error', err);
  }
}