import { cookies } from 'next/headers';
import crypto from 'crypto';
import { prisma } from './prisma';

const COOKIE = 'sg_session';
const SECRET = process.env.AUTH_SECRET || 'dev-secret';
export const AUTH_MODE = (process.env.AUTH_MODE || 'dev').toLowerCase();

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: string;
  canFleet: boolean;
  canTrips: boolean;
  wantsEmail: boolean;
  wantsPush: boolean;
};

function sign(value: string): string {
  const mac = crypto.createHmac('sha256', SECRET).update(value).digest('base64url');
  return `${value}.${mac}`;
}

function verify(signed: string | undefined): string | null {
  if (!signed) return null;
  const idx = signed.lastIndexOf('.');
  if (idx < 0) return null;
  const value = signed.slice(0, idx);
  const mac = signed.slice(idx + 1);
  const expected = crypto.createHmac('sha256', SECRET).update(value).digest('base64url');
  if (mac.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) return null;
  return value;
}

export async function setSession(userId: string) {
  cookies().set(COOKIE, sign(userId), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSession() {
  cookies().delete(COOKIE);
}

/** Ensures a dev admin exists and returns it (dev mode convenience). */
async function devUser(): Promise<SessionUser> {
  let user = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
  if (!user) {
    user = await prisma.user.create({
      data: { email: 'admin@spooner.local', name: 'Spooner Admin', role: 'ADMIN' },
    });
  }
  return user as SessionUser;
}

/** Resolve the current user, or null if not signed in (oidc mode). */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const raw = cookies().get(COOKIE)?.value;
  const userId = verify(raw);
  if (userId) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (user) return user as SessionUser;
  }
  if (AUTH_MODE === 'dev') {
    const u = await devUser();
    return u;
  }
  return null;
}

export function isAdmin(user: SessionUser | null): boolean {
  return user?.role === 'ADMIN';
}

export function canEdit(user: SessionUser | null): boolean {
  return user?.role === 'ADMIN' || user?.role === 'FAMILY';
}

export function canSeeFleet(user: SessionUser | null): boolean {
  return !!user && (user.role === 'ADMIN' || user.canFleet);
}

export function canSeeTrips(user: SessionUser | null): boolean {
  return !!user && (user.role === 'ADMIN' || user.canTrips);
}

/** Where to send a user by default, respecting their area access. */
export function landingPath(user: SessionUser | null): string | null {
  if (canSeeFleet(user)) return '/';
  if (canSeeTrips(user)) return '/trips';
  return null;
}
