/**
 * Server-side Web Push helper.
 *
 * Requires VAPID keys to be set in environment:
 *  - VAPID_PUBLIC_KEY
 *  - VAPID_PRIVATE_KEY
 *  - VAPID_SUBJECT (mailto:admin@example.com)
 *
 * Generate with:
 *   npx web-push generate-vapid-keys
 */

import webpush from 'web-push';

let configured = false;

function ensureConfigured() {
  if (configured) return true;

  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT ?? 'mailto:admin@example.com';

  if (!pub || !priv) {
    console.warn('[push] VAPID keys not set, push notifications disabled');
    return false;
  }

  webpush.setVapidDetails(subject, pub, priv);
  configured = true;
  return true;
}

export interface PushSubscriptionJSON {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export async function sendPushNotification(
  subscription: PushSubscriptionJSON,
  payload: {
    title: string;
    body: string;
    url?: string;
    tag?: string;
    icon?: string;
  }
): Promise<boolean> {
  if (!ensureConfigured()) return false;

  try {
    await webpush.sendNotification(
      subscription as any,
      JSON.stringify(payload),
      {
        TTL: 60 * 60, // 1 hour
      }
    );
    return true;
  } catch (err: any) {
    if (err.statusCode === 404 || err.statusCode === 410) {
      // Subscription expired/invalid - cleanup is the caller's job
      console.warn('[push] subscription expired', subscription.endpoint);
      return false;
    }
    console.error('[push] send failed', err);
    return false;
  }
}

export function getVapidPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY ?? null;
}