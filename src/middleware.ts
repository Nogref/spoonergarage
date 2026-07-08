import { NextRequest, NextResponse } from 'next/server';

// In OIDC mode, require a session cookie for app routes. Full signature
// verification happens server-side in getCurrentUser(); this is just routing.
export function middleware(req: NextRequest) {
  const mode = (process.env.AUTH_MODE || 'dev').toLowerCase();
  if (mode !== 'oidc') return NextResponse.next();

  const hasSession = !!req.cookies.get('sg_session')?.value;
  const { pathname } = req.nextUrl;
  const isPublic =
    pathname.startsWith('/login') ||
    pathname.startsWith('/api/auth') ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/uploads') ||
    pathname === '/favicon.ico';

  if (!hasSession && !isPublic) {
    return NextResponse.redirect(new URL('/login', req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
