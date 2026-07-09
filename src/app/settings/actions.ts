'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, isAdmin } from '@/lib/auth';

async function assertAdmin() {
  const user = await getCurrentUser();
  if (!isAdmin(user)) throw new Error('Admins only');
  return user!;
}

export async function updateUserRole(userId: string, role: string) {
  await assertAdmin();
  const valid = ['ADMIN', 'FAMILY', 'VIEWER'];
  if (!valid.includes(role)) return;
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) return;
  // Don't allow removing the last admin.
  if (target.role === 'ADMIN' && role !== 'ADMIN') {
    const admins = await prisma.user.count({ where: { role: 'ADMIN' } });
    if (admins <= 1) return;
  }
  await prisma.user.update({ where: { id: userId }, data: { role } });
  revalidatePath('/settings');
}

export async function updateUserPrefs(userId: string, wantsEmail: boolean, wantsPush: boolean) {
  await assertAdmin();
  await prisma.user.update({ where: { id: userId }, data: { wantsEmail, wantsPush } });
  revalidatePath('/settings');
}

export async function updateUserAccess(userId: string, canFleet: boolean, canTrips: boolean) {
  await assertAdmin();
  await prisma.user.update({ where: { id: userId }, data: { canFleet, canTrips } });
  revalidatePath('/settings');
}

export async function removeUser(userId: string) {
  const me = await assertAdmin();
  if (me.id === userId) return; // can't delete yourself
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (target?.role === 'ADMIN') {
    const admins = await prisma.user.count({ where: { role: 'ADMIN' } });
    if (admins <= 1) return;
  }
  await prisma.user.delete({ where: { id: userId } }).catch(() => {});
  revalidatePath('/settings');
}
