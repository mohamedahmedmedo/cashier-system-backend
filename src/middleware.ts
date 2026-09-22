import { NextRequest, NextResponse } from 'next/server';
import { createClient } from './lib/supabase/server';

const SUSPICIOUS_PATTERNS = [
  /\.\./,              // path traversal
  /%2e%2e/i,           // encoded traversal
  /\/\/\//,            // triple slash weirdness
  /\x00/,              // null byte
];

/**
 * Verify that a state-changing request (POST/PUT/DELETE/PATCH) originates
 * from the same origin we serve. Protects against cross-site request forgery
 * on top of Next.js's built-in Server Action checks.
 *
 * Allows:
 *   - Same Origin (Origin/Referer matches request origin)
 *   - GET/HEAD requests (safe methods, no CSRF risk)
 *   - Telegram webhook (uses shared secret instead)
 *   - Direct service-to-service calls with the right header
 */
function verifyCsrfOrigin(request: NextRequest): { ok: true } | { ok: false; reason: string } {
  const method = request.method.toUpperCase();

  // Safe methods don't need CSRF check
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return { ok: true };
  }

  const pathname = request.nextUrl.pathname;

  // Telegram webhook uses shared secret, not browser origin
  if (pathname.startsWith('/api/telegram')) {
    return { ok: true };
  }

  const origin = request.headers.get('origin');
  const referer = request.headers.get('referer');

  // Same-origin or no origin header (server-to-server with auth)
  if (!origin && !referer) {
    // Pure server-to-server — allowed if Authorization or webhook secret present
    if (
      request.headers.get('authorization') ||
      request.headers.get('x-telegram-bot-api-secret-token')
    ) {
      return { ok: true };
    }
    return { ok: false, reason: 'no origin or auth header' };
  }

  const expectedOrigin = request.nextUrl.origin;

  if (origin) {
    if (origin === expectedOrigin) return { ok: true };
    return { ok: false, reason: 'origin mismatch' };
  }

  if (referer) {
    try {
      const refererUrl = new URL(referer);
      if (refererUrl.origin === expectedOrigin) return { ok: true };
      return { ok: false, reason: 'referer origin mismatch' };
    } catch {
      return { ok: false, reason: 'invalid referer' };
    }
  }

  return { ok: false, reason: 'unknown' };
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Block immediately for suspicious paths (DoS/scanning protection)
  for (const pattern of SUSPICIOUS_PATTERNS) {
    if (pattern.test(pathname)) {
      return new NextResponse('Bad Request', { status: 400 });
    }
  }

  // CSRF protection on state-changing requests
  const csrfCheck = verifyCsrfOrigin(request);
  if (!csrfCheck.ok) {
    return NextResponse.json(
      { error: 'csrf_blocked', reason: csrfCheck.reason },
      { status: 403 }
    );
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const isAuthRoute = pathname.startsWith('/login');
  const isApiRoute = pathname.startsWith('/api/');
  const isTelegramWebhook = pathname.startsWith('/api/telegram');
  const isPublicAsset = pathname.startsWith('/_next') ||
                        isTelegramWebhook ||
                        pathname === '/favicon.ico';

  // Not logged in → API routes must return 401 JSON (not HTML redirect).
  if (!user && !isAuthRoute && !isPublicAsset) {
    if (isApiRoute) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Logged in but on login page → bounce to home
  if (user && isAuthRoute) {
    return NextResponse.redirect(new URL('/pos', request.url));
  }

  // Inject security headers on all responses
  const response = NextResponse.next();
  response.headers.set('X-Request-Id', crypto.randomUUID());
  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};