import { headers } from 'next/headers';
import { cache } from 'react';
import { prisma } from './prisma';

// Who is using the Garage?
//
// Inside Home Assistant, every request arrives through ingress. The Supervisor
// checks the HA login and adds X-Remote-User-Id / -Name / -Display-Name / -Groups
// headers. server.js removes those headers from anything that did NOT come from
// the Supervisor, so if they're here, they're trustworthy.
//
// AUTH_MODE=dev (local `npm run dev`) logs you in as a local admin instead.
export const AUTH_MODE = (process.env.AUTH_MODE || 'ha').toLowerCase();

export type SessionUser = {
  id: string;
  name: string;
  username: string | null;
  role: string;
  wantsPush: boolean;
  notifyService: string | null;
};

const HA_ADMIN_GROUP = 'system-admin';
const HA_READ_ONLY_GROUP = 'system-read-only';

function toSession(u: {
  id: string;
  name: string;
  username: string | null;
  role: string;
  wantsPush: boolean;
  notifyService: string | null;
}): SessionUser {
  return { id: u.id, name: u.name, username: u.username, role: u.role, wantsPush: u.wantsPush, notifyService: u.notifyService };
}

/** Ensures a dev admin exists and returns it (local development only). */
async function devUser(): Promise<SessionUser> {
  let user = await prisma.user.findFirst({ where: { role: 'ADMIN' }, orderBy: { createdAt: 'asc' } });
  if (!user) {
    user = await prisma.user.create({ data: { name: 'Spooner Admin', username: 'admin', role: 'ADMIN' } });
  }
  return toSession(user);
}

const norm = (s: string | null | undefined) => (s || '').trim().toLowerCase();

/**
 * A user imported from the old standalone app (Pocket ID era) has no HA id yet.
 * Link them on first HA sign-in if exactly one unlinked account matches by name,
 * username, or email local-part, so their service-log history stays attributed.
 */
async function findLegacyMatch(displayName: string, username: string | null) {
  const legacy = await prisma.user.findMany({ where: { haUserId: null } });
  const candidates = legacy.filter((u) => {
    const emailLocal = norm(u.email?.split('@')[0]);
    return (
      norm(u.name) === norm(displayName) ||
      (!!username && (norm(u.name) === norm(username) || emailLocal === norm(username)))
    );
  });
  return candidates.length === 1 ? candidates[0] : null;
}

async function resolveHaUser(
  haUserId: string,
  username: string | null,
  displayName: string | null,
  groupsRaw: string | null,
): Promise<SessionUser> {
  const groups = (groupsRaw || '').split(',').map((g) => g.trim()).filter(Boolean);
  const isHaAdmin = groups.includes(HA_ADMIN_GROUP);
  const name = displayName || username || 'Home Assistant user';

  let user = await prisma.user.findUnique({ where: { haUserId } });

  if (!user) {
    const legacy = await findLegacyMatch(name, username);
    if (legacy) {
      user = await prisma.user.update({
        where: { id: legacy.id },
        data: { haUserId, username, name, lastSeenAt: new Date(), ...(isHaAdmin ? { role: 'ADMIN' } : {}) },
      });
    } else {
      const role = isHaAdmin ? 'ADMIN' : groups.includes(HA_READ_ONLY_GROUP) ? 'VIEWER' : 'FAMILY';
      user = await prisma.user.create({ data: { haUserId, username, name, role, lastSeenAt: new Date() } });
    }
    return toSession(user);
  }

  // Keep name/username in sync with HA; HA admins are always Garage admins.
  const data: Record<string, unknown> = {};
  if (user.name !== name) data.name = name;
  if (username && user.username !== username) data.username = username;
  if (isHaAdmin && user.role !== 'ADMIN') data.role = 'ADMIN';
  if (!user.lastSeenAt || Date.now() - user.lastSeenAt.getTime() > 10 * 60_000) data.lastSeenAt = new Date();
  if (Object.keys(data).length) user = await prisma.user.update({ where: { id: user.id }, data });
  return toSession(user);
}

/** Resolve the current user for this request, or null if we can't tell who it is. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const h = headers();
  const haUserId = h.get('x-remote-user-id');
  if (haUserId) {
    return resolveHaUser(
      haUserId,
      h.get('x-remote-user-name'),
      h.get('x-remote-user-display-name'),
      h.get('x-remote-user-groups'),
    );
  }
  if (AUTH_MODE === 'dev') return devUser();
  return null;
});

export function isAdmin(user: SessionUser | null): boolean {
  return user?.role === 'ADMIN';
}

export function canEdit(user: SessionUser | null): boolean {
  return user?.role === 'ADMIN' || user?.role === 'FAMILY';
}
