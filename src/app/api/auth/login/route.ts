import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { AUTH_MODE, setSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { oidcEnabled, buildAuthUrl, randomToken } from '@/lib/oidc';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!oidcEnabled() || AUTH_MODE !== 'oidc') {
    // Dev mode: log straight in as the admin user.
    let user = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
    if (!user) user = await prisma.user.create({ data: { email: 'admin@spooner.local', name: 'Spooner Admin', role: 'ADMIN' } });
    await setSession(user.id);
    return NextResponse.redirect(new URL('/', process.env.APP_URL || 'http://localhost:3000'));
  }
  const state = randomToken();
  const nonce = randomToken();
  cookies().set('sg_oidc_state', state, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 600 });
  const url = await buildAuthUrl(state, nonce);
  return NextResponse.redirect(url);
}
