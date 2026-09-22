import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST/GET — clear Supabase session cookies and redirect to /login.
 * Used by SessionTimeout component for manual and idle-logout.
 */
async function handleLogout(req: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();

  const url = new URL('/login', req.url);
  url.searchParams.set('reason', 'logout');
  return NextResponse.redirect(url, { status: 303 });
}

export async function POST(req: NextRequest) {
  return handleLogout(req);
}

export async function GET(req: NextRequest) {
  return handleLogout(req);
}