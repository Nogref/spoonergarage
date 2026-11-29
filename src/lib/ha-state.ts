import { addDays } from 'date-fns';
import { prisma } from './prisma';
import { estimateMiles, itemStatus, rollupVehicleState, humanDue, complianceStatus } from './due';
import { getInstanceId } from './integration';
import { getPanelPath } from './ha';

// The JSON snapshot the Home Assistant integration polls (GET /api/ha/v1/state/).
// snake_case on purpose: it's consumed by Python.

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

export async function buildHaState() {
  const vehicles = await prisma.vehicle.findMany({
    where: { status: { not: 'retired' } },
    orderBy: { sortOrder: 'asc' },
    include: {
      serviceItems: { where: { active: true }, orderBy: { sortOrder: 'asc' } },
      odometer: { orderBy: { readingDate: 'desc' }, take: 1 },
      compliance: true,
      serviceLogs: { orderBy: { date: 'desc' }, take: 1 },
    },
  });
  const now = new Date();

  return {
    instance_id: getInstanceId(),
    version: process.env.SG_VERSION || 'dev',
    panel_path: await getPanelPath(),
    generated_at: now.toISOString(),
    vehicles: vehicles.map((v) => {
      const stored = v.status === 'in_storage';
      const latest = v.odometer[0];
      const { miles, estimated } = estimateMiles(v, latest);
      const perDay = (v.avgMilesPerYear || 0) / 365;

      const items = v.serviceItems.map((it) => {
        const s = itemStatus(it, miles, stored, now, v.generatorHours);
        // For mileage-driven items, project a calendar date from the average driving rate.
        const projected =
          s.milesLeft !== null && !stored && perDay > 0 ? addDays(now, Math.max(0, Math.round(s.milesLeft / perDay))) : null;
        const candidates = [s.nextDueDate, projected].filter((d): d is Date => !!d);
        const dueDate = candidates.length ? new Date(Math.min(...candidates.map((d) => d.getTime()))) : null;
        return {
          id: it.id,
          name: it.type,
          category: it.category,
          state: stored && s.reason === 'miles' ? 'paused' : s.state,
          reason: s.reason,
          label: humanDue(s, stored),
          miles_left: s.milesLeft,
          days_left: s.daysLeft,
          hours_left: s.hoursLeft,
          next_due_miles: s.nextDueMiles,
          next_due_date: day(s.nextDueDate),
          next_due_hours: s.nextDueHours,
          projected_due_date: day(projected),
          due_date: day(dueDate), // earliest of date-based and mileage-projected
          interval_miles: it.intervalMiles,
          interval_months: it.intervalMonths,
          interval_hours: it.intervalHours,
          last_done_date: day(it.lastDoneDate),
          last_done_miles: it.lastDoneMiles,
          last_done_hours: it.lastDoneHours,
        };
      });

      const compliance = v.compliance.map((c) => {
        const cs = complianceStatus(c.expiresOn, c.reminderDays, now);
        return {
          id: c.id,
          type: c.type, // registration | insurance | inspection
          provider: c.provider,
          expires_on: day(c.expiresOn),
          days_left: cs.daysLeft,
          reminder_days: c.reminderDays,
          state: cs.state,
        };
      });

      const states = [...items.map((i) => (i.state === 'paused' ? 'good' : i.state)), ...compliance.map((c) => c.state)] as (
        | 'good'
        | 'soon'
        | 'overdue'
      )[];
      const state = rollupVehicleState(v.status, states);
      const attention = items
        .filter((i) => i.state === 'soon' || i.state === 'overdue')
        .sort((a, b) => (a.state === 'overdue' ? -1 : 1) - (b.state === 'overdue' ? -1 : 1));
      const upcoming = items
        .filter((i) => i.state !== 'paused' && i.due_date)
        .sort((a, b) => (a.due_date! < b.due_date! ? -1 : 1));
      const next = attention[0] ?? upcoming[0] ?? null;

      return {
        id: v.id,
        name: v.name,
        year: v.year,
        make: v.make,
        model: v.model,
        trim: v.trim,
        vin: v.vin,
        status: v.status, // active | in_storage
        state, // good | soon | overdue | stored
        is_rv: v.isRv,
        odometer: miles,
        odometer_estimated: estimated,
        last_reading_miles: latest?.miles ?? null,
        last_reading_at: iso(latest?.readingDate),
        avg_miles_per_year: v.avgMilesPerYear,
        generator_hours: v.generatorHours,
        winterize_month: v.winterizeMonth,
        dewinterize_month: v.dewinterizeMonth,
        attention_count: attention.length + compliance.filter((c) => c.state !== 'good').length,
        next_service: next ? { id: next.id, name: next.name, label: next.label, state: next.state, due_date: next.due_date } : null,
        last_service: v.serviceLogs[0]
          ? { description: v.serviceLogs[0].description, date: day(v.serviceLogs[0].date), cost: v.serviceLogs[0].cost }
          : null,
        items,
        compliance,
      };
    }),
  };
}

export type HaState = Awaited<ReturnType<typeof buildHaState>>;
