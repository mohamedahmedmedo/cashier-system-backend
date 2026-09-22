import { createServerClient, type CookieMethodsServer } from '@supabase/ssr';
import { cookies } from 'next/headers';

// Absolute session expiry (NOT just cookie lifetime). Users will need to log in
// again after this many hours regardless of activity.
const ABSOLUTE_SESSION_HOURS = 12;

export async function createClient() {
  const cookieStore = await cookies();
  const maxAgeSeconds = ABSOLUTE_SESSION_HOURS * 60 * 60;

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll: ((cookiesToSet: Parameters<NonNullable<CookieMethodsServer['setAll']>>[0]) => {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              // Enforce secure cookie attributes + absolute session expiry
              cookieStore.set(name, value, {
                ...options,
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                path: '/',
                maxAge: maxAgeSeconds,
              });
            });
          } catch {
            // The `setAll` method was called from a Server Component.
            // This can be ignored if you have middleware refreshing user sessions.
          }
        }) as NonNullable<CookieMethodsServer['setAll']>,
      },
    }
  );
}