import { prisma } from './prisma';
import { estimateMiles, itemStatus, rollupVehicleState, type VehicleState } from './due';
import { emptyTrip, type TripData } from './trip-types';

export function parseTripData(json: string | null | undefined): TripData {
  const base = emptyTrip();
  if (!json) return base;
  try {
    const parsed = JSON.parse(json);
    return { ...base, ...parsed };
  } catch {
    return base;
  }
}

export function parseVehicleIds(json: string | null | undefined): string[] {
  if (!json) return [];
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

type AccessUser = { id: string; role: string } | null;

export function canUserSeeTrip(user: AccessUser, trip: { restricted: boolean; allowedUserIds: string | null }): boolean {
  if (!user) return false;
  if (user.role === 'ADMIN') return true;
  if (!trip.restricted) return true;
  return parseVehicleIds(trip.allowedUserIds).includes(user.id);
}

export async function getTrips(user: AccessUser) {
  const all = await prisma.trip.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] });
  const trips = all.filter((t) => canUserSeeTrip(user, t));
  return trips.map((t) => {
    const data = parseTripData(t.data);
    const spent = data.expenses.reduce((s, e) => s + e.amt, 0);
    const budget = data.budget.reduce((s, b) => s + b.amount, 0);
    return {
      id: t.id,
      name: t.name,
      subtitle: t.subtitle,
      status: t.status,
      startText: t.startText,
      durationText: t.durationText,
      stops: data.stops.length,
      parks: data.stops.filter((s) => s.type === 'park').length,
      spent,
      budget,
    };
  });
}

export interface VehicleReadiness {
  id: string;
  name: string;
  state: VehicleState;
  headline: string;
}

export async function getVehiclesReadiness(ids: string[]): Promise<VehicleReadiness[]> {
  if (ids.length === 0) return [];
  const vehicles = await prisma.vehicle.findMany({
    where: { id: { in: ids } },
    include: {
      serviceItems: { where: { active: true } },
      odometer: { orderBy: { readingDate: 'desc' }, take: 1 },
      compliance: true,
    },
  });
  return vehicles.map((v) => {
    const { miles } = estimateMiles(v, v.odometer[0]);
    const stored = v.status === 'in_storage';
    const statuses = v.serviceItems.map((it) => itemStatus(it, miles, stored, new Date(), v.generatorHours));
    const overdue = statuses.filter((s) => s.state === 'overdue').length;
    const soon = statuses.filter((s) => s.state === 'soon').length;
    const state = rollupVehicleState(v.status === 'in_storage' ? 'active' : v.status, statuses.map((s) => s.state));
    const headline =
      overdue > 0 ? `${overdue} item${overdue > 1 ? 's' : ''} overdue` :
      soon > 0 ? `${soon} item${soon > 1 ? 's' : ''} due soon` :
      'Ready to roll';
    return { id: v.id, name: v.name, state, headline };
  });
}

export async function getTrip(id: string, user: AccessUser) {
  const trip = await prisma.trip.findUnique({ where: { id } });
  if (!trip) return null;
  if (!canUserSeeTrip(user, trip)) return null;
  const data = parseTripData(trip.data);
  const vehicleIds = parseVehicleIds(trip.vehicleIds);
  const allowedUserIds = parseVehicleIds(trip.allowedUserIds);
  const readiness = await getVehiclesReadiness(vehicleIds);
  return { trip, data, vehicleIds, allowedUserIds, readiness };
}

/**
 * Merge an incoming (partial) trip document into the existing one, de-duplicated,
 * so an import is safe to re-run. Returns the merged data + counts of what was added.
 */
export function mergeTripData(base: TripData, incoming: any): { data: TripData; counts: Record<string, number> } {
  const d: TripData = JSON.parse(JSON.stringify(base));
  const counts: Record<string, number> = { stops: 0, schedule: 0, budget: 0, budgetExtras: 0, checklists: 0, reference: 0 };
  const inc = incoming || {};

  if (Array.isArray(inc.stops)) {
    const have = new Set<string>();
    for (const s of d.stops) { if (s.id) have.add(s.id.toLowerCase()); if (s.name) have.add(s.name.toLowerCase()); }
    for (const s of inc.stops) {
      if (!s || typeof s.lat !== 'number' || typeof s.lng !== 'number' || !s.name) continue;
      const nameKey = String(s.name).toLowerCase();
      const idKey = s.id ? String(s.id).toLowerCase() : null;
      if (have.has(nameKey) || (idKey && have.has(idKey))) continue;
      const newId = s.id || 'stop-' + nameKey.replace(/[^a-z0-9]/g, '').slice(0, 14) + '-' + (d.stops.length + counts.stops);
      have.add(nameKey); have.add(newId.toLowerCase());
      d.stops.push({
        id: newId, type: s.type || 'boon', name: String(s.name), lat: s.lat, lng: s.lng, tag: s.tag, warn: s.warn, body: s.body || '', approx: s.approx,
        route: s.route === true ? true : undefined,
        routeJeep: s.routeJeep === true ? true : undefined,
        groupId: s.groupId ? String(s.groupId) : undefined,
      });
      counts.stops++;
    }
  }
  if (Array.isArray(inc.schedule)) {
    const have = new Set(d.schedule.map((r) => (r.ph + '|' + r.where).toLowerCase()));
    for (const r of inc.schedule) {
      if (!r || !r.where) continue;
      const key = ((r.ph || '') + '|' + r.where).toLowerCase();
      if (have.has(key)) continue;
      have.add(key);
      d.schedule.push({ ph: String(r.ph || ''), days: String(r.days || ''), where: String(r.where), notes: String(r.notes || '') });
      counts.schedule++;
    }
  }
  for (const field of ['budget', 'budgetExtras'] as const) {
    if (Array.isArray(inc[field])) {
      const have = new Set(d[field].map((b) => b.cat.toLowerCase()));
      for (const b of inc[field]) {
        if (!b || !b.cat) continue;
        if (have.has(String(b.cat).toLowerCase())) continue;
        have.add(String(b.cat).toLowerCase());
        d[field].push({ cat: String(b.cat), amount: Number(b.amount) || 0, note: b.note });
        counts[field]++;
      }
    }
  }
  if (Array.isArray(inc.checklists)) {
    for (const sec of inc.checklists) {
      if (!sec || !sec.section || !Array.isArray(sec.items)) continue;
      const existing = d.checklists.find((c) => c.section.toLowerCase() === String(sec.section).toLowerCase());
      if (existing) {
        const have = new Set(existing.items.map((i) => i.toLowerCase()));
        for (const it of sec.items) { if (it && !have.has(String(it).toLowerCase())) { existing.items.push(String(it)); counts.checklists++; } }
      } else {
        d.checklists.push({ section: String(sec.section), items: sec.items.map(String) });
        counts.checklists++;
      }
    }
  }
  if (Array.isArray(inc.reference)) {
    const have = new Set(d.reference.map((r) => r.h.toLowerCase()));
    for (const blk of inc.reference) {
      if (!blk || !blk.h || !Array.isArray(blk.rows)) continue;
      if (have.has(String(blk.h).toLowerCase())) continue;
      have.add(String(blk.h).toLowerCase());
      d.reference.push({ h: String(blk.h), rows: blk.rows });
      counts.reference++;
    }
  }
  if (inc.meta && typeof inc.meta === 'object') d.meta = { ...d.meta, ...inc.meta };
  if (Array.isArray(inc.routeOutbound) && inc.routeOutbound.length) d.routeOutbound = inc.routeOutbound;
  if (Array.isArray(inc.routeHome) && inc.routeHome.length) d.routeHome = inc.routeHome;

  return { data: d, counts };
}

/** Load, mutate, and persist a trip's JSON document. */
export async function patchTripData(id: string, mutate: (d: TripData) => void) {
  const trip = await prisma.trip.findUnique({ where: { id } });
  if (!trip) return;
  const data = parseTripData(trip.data);
  mutate(data);
  await prisma.trip.update({ where: { id }, data: { data: JSON.stringify(data) } });
}
