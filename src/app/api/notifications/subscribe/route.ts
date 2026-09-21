import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getVapidPublicKey } from '@/lib/push';
import { rateLimit, getClientIp } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET — return VAPID public key for client subscription
 * POST — store a new push subscription
 * DELETE — remove a subscription
 */

export async function GET() {
  const key = getVapidPublicKey();
  return NextResponse.json({
    publicKey: key,
    enabled: !!key,
  });
}

export async function POST(req: NextRequest) {
  // Rate limit: 20 subscription writes per IP per minute
  const ip = getClientIp(req.headers);
  if (!rateLimit(`push:${ip}`, { limit: 20, windowMs: 60_000 })) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const body = await req.json();
  const { endpoint, keys } = body;

  if (!endpoint || !keys?.p256dh || !keys?.auth) {
    return NextResponse.json({ error: 'invalid subscription' }, { status: 400 });
  }

  // Cap field sizes to prevent abuse
  if (
    typeof endpoint !== 'string' || endpoint.length > 512 ||
    typeof keys.p256dh !== 'string' || keys.p256dh.length > 256 ||
    typeof keys.auth !== 'string' || keys.auth.length > 256
  ) {
    return NextResponse.json({ error: 'invalid subscription' }, { status: 400 });
  }

  const userAgent = req.headers.get('user-agent') ?? null;

  const { error } = await supabase
    .from('push_subscriptions')
    .upsert({
      user_id: user.id,
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      user_agent: userAgent,
      is_active: true,
    }, { onConflict: 'endpoint' });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Ensure preferences row exists
  await supabase
    .from('notification_preferences')
    .upsert({
      user_id: user.id,
      push_enabled: true,
    }, { onConflict: 'user_id' });

  return NextResponse.json({ success: true });
}

export async function DELETE(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const body = await req.json();
  const { endpoint } = body;

  if (!endpoint) {
    return NextResponse.json({ error: 'endpoint required' }, { status: 400 });
  }

  await supabase
    .from('push_subscriptions')
    .delete()
    .eq('endpoint', endpoint)
    .eq('user_id', user.id);

  return NextResponse.json({ success: true });
}