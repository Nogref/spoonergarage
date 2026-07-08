import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { setSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { exchangeCode } from '@/lib/oidc';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const savedState = cookies().get('sg_oidc_state')?.value;
  const appUrl = process.env.APP_URL || 'http://localhost:3000';

  if (!code || !state || state !== savedState) {
    return NextResponse.redirect(new URL('/login?error=state', appUrl));
  }
  try {
    const profile = await exchangeCode(code);
    // Upsert user. First-ever user becomes ADMIN.
    const count = await prisma.user.count();
    const user = await prisma.user.upsert({
      where: { email: profile.email },
      update: { name: profile.name },
      create: { email: profile.email, name: profile.name, role: count === 0 ? 'ADMIN' : 'FAMILY' },
    });
    await setSession(user.id);
    cookies().delete('sg_oidc_state');
    return NextResponse.redirect(new URL('/', appUrl));
  } catch (e) {
    return NextResponse.redirect(new URL('/login?error=exchange', appUrl));
  }
}
