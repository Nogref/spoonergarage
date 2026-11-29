import { differenceInCalendarDays } from 'date-fns';
import { prisma } from './prisma';
import { estimateMiles, itemStatus, humanDue } from './due';
import { callService, fireEvent, getPanelPath, persistentNotification, underSupervisor } from './ha';
import { getOptions } from './options';

export type Notice = {
  vehicle: string;
  vehicleId: string;
  title: string;
  detail: string;
  state: 'soon' | 'overdue';
  refKey: string;
  kind: 'miles' | 'date';
};

export async function collectNotices(): Promise<Notice[]> {
  const notices: Notice[] = [];
  const vehicles = await prisma.vehicle.findMany({
    where: { status: { not: 'retired' } },
    include: {
      serviceItems: { where: { active: true } },
      odometer: { orderBy: { readingDate: 'desc' }, take: 1 },
      compliance: true,
    },
  });

  for (const v of vehicles) {
    const stored = v.status === 'in_storage';
    const { miles } = estimateMiles(v, v.odometer[0]);

    for (const it of v.serviceItems) {
      const s = itemStatus(it, miles, stored, new Date(), v.generatorHours);
      if (s.state === 'soon' || s.state === 'overdue') {
        notices.push({
          vehicle: v.name,
          vehicleId: v.id,
          title: it.type,
          detail: humanDue(s, stored),
          state: s.state,
          refKey: `item:${it.id}`,
          kind: s.reason === 'miles' ? 'miles' : 'date',
        });
      }
    }

    for (const c of v.compliance) {
      const daysLeft = differenceInCalendarDays(c.expiresOn, new Date());
      if (daysLeft <= 0 || daysLeft <= c.reminderDays) {
        notices.push({
          vehicle: v.name,
          vehicleId: v.id,
          title: `${c.type[0].toUpperCase()}${c.type.slice(1)} ${daysLeft <= 0 ? 'expired' : 'expiring'}`,
          detail: daysLeft <= 0 ? `${Math.abs(daysLeft)} days ago` : `in ${daysLeft} days`,
          state: daysLeft <= 0 ? 'overdue' : 'soon',
          refKey: `compliance:${c.id}`,
          kind: 'date',
        });
      }
    }

    // Seasonal winterize / de-winterize (fires ~3 weeks before the target month)
    for (const season of ['winterize', 'dewinterize'] as const) {
      const month = season === 'winterize' ? v.winterizeMonth : v.dewinterizeMonth;
      if (!month) continue;
      // winterize when still active; de-winterize when in storage
      if (season === 'winterize' && v.status === 'in_storage') continue;
      if (season === 'dewinterize' && v.status !== 'in_storage') continue;
      const t = nextMonthStart(month);
      if (t.days <= 21) {
        notices.push({
          vehicle: v.name,
          vehicleId: v.id,
          title: season === 'winterize' ? `Time to winterize ${v.name}` : `Time to de-winterize ${v.name}`,
          detail: t.days <= 0 ? `${t.monthName} is here` : `${t.monthName} in ${t.days} days`,
          state: 'soon',
          refKey: `season:${season}:${v.id}:${t.year}`,
          kind: 'date',
        });
      }
    }
  }
  return notices;
}

function nextMonthStart(month: number): { days: number; year: number; monthName: string } {
  const today = new Date();
  let target = new Date(today.getFullYear(), month - 1, 1);
  if (differenceInCalendarDays(target, today) < -14) target = new Date(today.getFullYear() + 1, month - 1, 1);
  return {
    days: differenceInCalendarDays(target, today),
    year: target.getFullYear(),
    monthName: target.toLocaleString('en-US', { month: 'long' }),
  };
}

async function filterNew(notices: Notice[]): Promise<Notice[]> {
  const fresh: Notice[] = [];
  for (const n of notices) {
    const existing = await prisma.reminder.findUnique({ where: { refKey_state: { refKey: n.refKey, state: n.state } } });
    if (!existing) fresh.push(n);
  }
  return fresh;
}

async function recordSent(notices: Notice[]) {
  for (const n of notices) {
    await prisma.reminder.deleteMany({ where: { refKey: n.refKey } });
    await prisma.reminder.create({ data: { refKey: n.refKey, state: n.state, kind: n.kind, vehicleId: n.vehicleId } });
  }
}

export const REMINDER_EVENT = 'spooner_garage_reminder';
const PERSISTENT_ID = 'spooner_garage_reminders';

/**
 * Push one notification to a Home Assistant notify action (usually a phone from the
 * Companion app). `data` covers both iOS and Android: tap opens the Garage panel,
 * repeat pushes replace each other, overdue items break through Focus/DND politely.
 */
export async function pushToNotifyService(service: string, title: string, message: string, urgent: boolean): Promise<boolean> {
  const panel = await getPanelPath();
  return callService('notify', service, {
    title,
    message,
    data: {
      url: panel, // iOS
      clickAction: panel, // Android
      tag: 'spooner-garage',
      group: 'spooner-garage',
      channel: 'Spooner Garage',
      priority: urgent ? 'high' : 'normal',
      ttl: urgent ? 0 : undefined,
      push: { 'interruption-level': urgent ? 'time-sensitive' : 'active' },
    },
  });
}

async function deliver(title: string, message: string, urgent: boolean, fresh: Notice[]): Promise<{ delivered: number; channels: number }> {
  let channels = 0;
  let delivered = 0;

  // 1) Each family member's chosen phone/notify target.
  const users = await prisma.user.findMany({ where: { wantsPush: true, notifyService: { not: null } } });
  const targets = Array.from(new Set(users.map((u) => u.notifyService!).filter(Boolean)));
  for (const svc of targets) {
    channels++;
    if (await pushToNotifyService(svc, title, message, urgent)) delivered++;
  }

  // 2) Home Assistant's own notification panel (bell icon).
  if (getOptions().persistent_notifications) {
    channels++;
    const body = `${message}\n\n[Open Spooner Garage](${await getPanelPath()})`;
    if (await persistentNotification(PERSISTENT_ID, title, body)) delivered++;
  }

  // 3) An event for automations: trigger on "spooner_garage_reminder".
  channels++;
  const eventOk = await fireEvent(REMINDER_EVENT, {
    overdue: fresh.filter((n) => n.state === 'overdue').length,
    soon: fresh.filter((n) => n.state === 'soon').length,
    title,
    message,
    items: fresh.map((n) => ({ vehicle: n.vehicle, vehicle_id: n.vehicleId, title: n.title, detail: n.detail, state: n.state })),
  });
  if (eventOk) delivered++;

  return { delivered, channels };
}

export async function runReminderSweep(): Promise<{ active: number; sent: number; delivered: number }> {
  const all = await collectNotices();
  const fresh = await filterNew(all);
  if (fresh.length === 0) return { active: all.length, sent: 0, delivered: 0 };

  const overdue = fresh.filter((n) => n.state === 'overdue');
  const soon = fresh.filter((n) => n.state === 'soon');
  const lines = [
    ...overdue.map((n) => `🔴 ${n.vehicle} — ${n.title} (${n.detail})`),
    ...soon.map((n) => `🟡 ${n.vehicle} — ${n.title} (${n.detail})`),
  ];
  const title = `Spooner Garage: ${
    overdue.length ? `${overdue.length} overdue${soon.length ? `, ${soon.length} due soon` : ''}` : `${soon.length} due soon`
  }`;
  const message = lines.join('\n');

  const { delivered } = await deliver(title, message, overdue.length > 0, fresh);
  // Only mark these as sent if Home Assistant actually got them; otherwise try again next sweep.
  if (delivered > 0 || !underSupervisor()) await recordSent(fresh);
  if (!underSupervisor()) console.log(`[spooner-garage] (not in Home Assistant) would notify:\n${title}\n${message}`);
  return { active: all.length, sent: fresh.length, delivered };
}
