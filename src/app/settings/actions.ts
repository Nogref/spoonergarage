'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, isAdmin } from '@/lib/auth';
import { pushToNotifyService, runReminderSweep } from '@/lib/reminders';
import { announce, rotateApiToken } from '@/lib/integration';
import { underSupervisor } from '@/lib/ha';

async function assertAdmin() {
  const user = await getCurrentUser();
  if (!isAdmin(user)) throw new Error('Admins only');
  return user!;
}

/** Admins can change anyone; everyone can change their own reminder settings. */
async function assertSelfOrAdmin(userId: string) {
  const user = await getCurrentUser();
  if (!user) throw new Error('Not signed in');
  if (user.id !== userId && !isAdmin(user)) throw new Error('Not allowed');
  return user;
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

export async function updateUserNotify(userId: string, wantsPush: boolean, notifyService: string | null) {
  await assertSelfOrAdmin(userId);
  const svc = notifyService && /^[a-z0-9_]+$/.test(notifyService) ? notifyService : null;
  await prisma.user.update({ where: { id: userId }, data: { wantsPush, notifyService: svc } });
  revalidatePath('/settings');
}

export async function sendTestNotification(userId: string): Promise<{ ok: boolean; message: string }> {
  await assertSelfOrAdmin(userId);
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target?.notifyService) return { ok: false, message: 'Pick a phone first.' };
  if (!underSupervisor()) return { ok: false, message: 'Not running inside Home Assistant.' };
  const ok = await pushToNotifyService(
    target.notifyService,
    'Spooner Garage test',
    `Hi ${target.name.split(' ')[0]} — reminders from the Garage will show up like this.`,
    false,
  );
  return ok
    ? { ok: true, message: 'Sent. Check the phone.' }
    : { ok: false, message: `Home Assistant couldn’t send to notify.${target.notifyService}. Check the App log.` };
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

export async function rotateIntegrationToken(): Promise<{ ok: boolean; message: string }> {
  await assertAdmin();
  rotateApiToken();
  const announced = await announce();
  revalidatePath('/settings');
  return {
    ok: true,
    message: announced
      ? 'New token issued and sent to Home Assistant. The integration picks it up automatically.'
      : 'New token issued. Update it in the integration (Devices & services → Spooner Garage → Reconfigure).',
  };
}

export async function runRemindersNow(): Promise<{ ok: boolean; message: string }> {
  await assertAdmin();
  const r = await runReminderSweep();
  if (r.active === 0) return { ok: true, message: 'Nothing is due — no reminders to send.' };
  if (r.sent === 0) return { ok: true, message: `${r.active} item(s) due, but everyone’s already been reminded about them.` };
  return { ok: true, message: `Sent ${r.sent} reminder(s) to ${r.delivered} channel(s).` };
}
