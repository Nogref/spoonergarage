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

/** Load, mutate, and persist a trip's JSON document. */
export async function patchTripData(id: string, mutate: (d: TripData) => void) {
  const trip = await prisma.trip.findUnique({ where: { id } });
  if (!trip) return;
  const data = parseTripData(trip.data);
  mutate(data);
  await prisma.trip.update({ where: { id }, data: { data: JSON.stringify(data) } });
}
