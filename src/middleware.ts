import { NextRequest, NextResponse } from 'next/server';
import { createClient } from './lib/supabase/server';

const SUSPICIOUS_PATTERNS = [
  /\.\./,              // path traversal
  /%2e%2e/i,           // encoded traversal
  /\/\/\//,            // triple slash weirdness
  /\x00/,              // null byte
];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Block immediately for suspicious paths (DoS/scanning protection)
  for (const pattern of SUSPICIOUS_PATTERNS) {
    if (pattern.test(pathname)) {
      return new NextResponse('Bad Request', { status: 400 });
    }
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