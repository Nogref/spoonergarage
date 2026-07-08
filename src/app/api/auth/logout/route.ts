import { NextResponse } from 'next/server';
import { clearSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  await clearSession();
  return NextResponse.redirect(new URL('/login', process.env.APP_URL || 'http://localhost:3000'));
}
