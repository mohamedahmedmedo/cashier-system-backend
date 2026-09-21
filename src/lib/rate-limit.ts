/**
 * Simple in-memory sliding-window rate limiter.
 *
 * Suitable for single-region serverless or self-hosted use. Tracks requests
 * per key (IP, IP+email, chat_id, ...) and rejects requests above the limit.
 *
 * Note: state is per-instance. For strict multi-instance enforcement pair
 * this with Redis (or Vercel/Upstash) — for a single store this is adequate.
 */

const buckets = new Map<string, number[]>();

function prune(key: string, windowMs: number, now: number) {
  const arr = buckets.get(key);
  if (!arr) return;
  while (arr.length > 0 && now - arr[0] > windowMs) arr.shift();
  if (arr.length === 0) buckets.delete(key);
}

/**
 * Attempt to consume one token.
 * Returns true if the call is allowed, false if rate-limited.
 */
export function rateLimit(
  key: string,
  opts: { limit: number; windowMs: number } = { limit: 20, windowMs: 60_000 }
): boolean {
  const now = Date.now();
  prune(key, opts.windowMs, now);

  const arr = buckets.get(key) ?? [];
  if (arr.length >= opts.limit) return false;

  arr.push(now);
  buckets.set(key, arr);
  return true;
}

export function getClientIp(headers: { get(name: string): string | null }): string {
  const fwd = headers.get('x-forwarded-for');
  if (fwd) {
    const first = fwd.split(',')[0].trim();
    if (first) return first;
  }
  return headers.get('x-real-ip') ?? 'unknown';
}

export function sanitizeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}