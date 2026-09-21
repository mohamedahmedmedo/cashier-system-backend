import { NextRequest, NextResponse } from 'next/server';
import { logoutAction } from '@/app/actions/auth';

export async function POST(req: NextRequest) {
  await logoutAction();
  return NextResponse.redirect(new URL('/login', req.url));
}

export async function GET(req: NextRequest) {
  await logoutAction();
  return NextResponse.redirect(new URL('/login', req.url));
}