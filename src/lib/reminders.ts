import { differenceInCalendarDays } from 'date-fns';
import nodemailer from 'nodemailer';
import { prisma } from './prisma';
import { estimateMiles, itemStatus, humanDue } from './due';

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

async function sendEmail(subject: string, text: string) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM, REMINDER_EMAILS } = process.env;
  if (!SMTP_HOST) return;
  // Recipients = explicit REMINDER_EMAILS + any family member who opted into email.
  const envEmails = (REMINDER_EMAILS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const users = await prisma.user.findMany({ where: { wantsEmail: true }, select: { email: true } });
  const userEmails = users.map((u) => u.email).filter((e) => e && /@/.test(e) && !e.endsWith('@spooner.local') && !e.endsWith('@pocket-id'));
  const recipients = Array.from(new Set([...envEmails, ...userEmails]));
  if (recipients.length === 0) return;
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT || 587),
    secure: Number(SMTP_PORT) === 465,
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
  });
  await transport.sendMail({ from: SMTP_FROM || SMTP_USER, to: recipients.join(', '), subject, text });
}

async function sendPush(title: string, message: string, high: boolean) {
  const { NTFY_URL, NTFY_TOPIC, NTFY_TOKEN } = process.env;
  if (!NTFY_URL || !NTFY_TOPIC) return;
  const headers: Record<string, string> = { Title: title, Priority: high ? 'high' : 'default', Tags: 'wrench' };
  if (NTFY_TOKEN) headers.Authorization = `Bearer ${NTFY_TOKEN}`;
  await fetch(`${NTFY_URL.replace(/\/$/, '')}/${NTFY_TOPIC}`, { method: 'POST', headers, body: message });
}

export async function runReminderSweep(): Promise<{ active: number; sent: number }> {
  const all = await collectNotices();
  const fresh = await filterNew(all);
  if (fresh.length === 0) return { active: all.length, sent: 0 };

  const overdue = fresh.filter((n) => n.state === 'overdue');
  const soon = fresh.filter((n) => n.state === 'soon');
  const lines = [
    ...overdue.map((n) => `🔴 ${n.vehicle} — ${n.title} (${n.detail})`),
    ...soon.map((n) => `🟡 ${n.vehicle} — ${n.title} (${n.detail})`),
  ];
  const subject = `Spooner Garage: ${overdue.length ? `${overdue.length} overdue` : `${soon.length} due soon`}`;
  const body = `The Spooner Garage maintenance update:\n\n${lines.join('\n')}\n\nOpen the app to log service or update mileage.`;

  await sendEmail(subject, body);
  await sendPush(subject, lines.join('\n'), overdue.length > 0);
  await recordSent(fresh);
  return { active: all.length, sent: fresh.length };
}
