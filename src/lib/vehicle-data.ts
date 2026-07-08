import { prisma } from './prisma';
import { estimateMiles, itemStatus, rollupVehicleState, humanDue, complianceStatus, type ItemStatus, type VehicleState } from './due';

const COMPLIANCE_LABELS: Record<string, string> = { registration: 'Registration', insurance: 'Insurance', inspection: 'Inspection' };

export interface FleetVehicle {
  id: string;
  name: string;
  year: number | null;
  make: string | null;
  model: string | null;
  trim: string | null;
  color: string | null;
  photoUrl: string | null;
  status: string;
  currentMiles: number | null;
  estimated: boolean;
  state: VehicleState;
  oil: { status: ItemStatus; label: string; type: string } | null;
  headline: string; // the single most-urgent line
  attentionItems: { type: string; label: string; state: string }[];
}

export async function getFleet(): Promise<FleetVehicle[]> {
  const vehicles = await prisma.vehicle.findMany({
    where: { status: { not: 'retired' } },
    orderBy: { sortOrder: 'asc' },
    include: {
      serviceItems: { where: { active: true }, orderBy: { sortOrder: 'asc' } },
      odometer: { orderBy: { readingDate: 'desc' }, take: 1 },
      compliance: true,
    },
  });

  return vehicles.map((v) => {
    const latest = v.odometer[0];
    const { miles, estimated } = estimateMiles(v, latest);
    const stored = v.status === 'in_storage';

    const statuses = v.serviceItems.map((it) => ({ it, s: itemStatus(it, miles, stored, new Date(), v.generatorHours) }));
    const compAttention = v.compliance
      .map((c) => ({ c, cs: complianceStatus(c.expiresOn, c.reminderDays) }))
      .filter((x) => x.cs.state !== 'good')
      .map((x) => ({ type: `${COMPLIANCE_LABELS[x.c.type] || x.c.type} ${x.cs.daysLeft <= 0 ? 'expired' : 'expiring'}`, label: x.cs.label, state: x.cs.state }));

    const allStates = [...statuses.map((x) => x.s.state), ...compAttention.map((c) => c.state as any)];
    const state = rollupVehicleState(v.status, allStates);

    const oilEntry = statuses.find((x) => /oil/i.test(x.it.type));
    const attention = [
      ...statuses.filter((x) => x.s.state !== 'good').map((x) => ({ type: x.it.type, label: humanDue(x.s, stored), state: x.s.state })),
      ...compAttention,
    ].sort((a, b) => (a.state === 'overdue' ? -1 : 1));

    let headline: string;
    if (stored && state !== 'overdue') headline = 'In storage — mileage paused';
    else if (attention.length) headline = `${attention[0].type}: ${attention[0].label}`;
    else if (oilEntry) headline = `Oil change: ${humanDue(oilEntry.s, stored)}`;
    else headline = 'All caught up';

    return {
      id: v.id,
      name: v.name,
      year: v.year,
      make: v.make,
      model: v.model,
      trim: v.trim,
      color: v.color,
      photoUrl: v.photoUrl,
      status: v.status,
      currentMiles: miles,
      estimated,
      state,
      oil: oilEntry ? { status: oilEntry.s, label: humanDue(oilEntry.s, stored), type: oilEntry.it.type } : null,
      headline,
      attentionItems: attention,
    };
  });
}

export async function getVehicleDetail(id: string) {
  const v = await prisma.vehicle.findUnique({
    where: { id },
    include: {
      serviceItems: { where: { active: true }, orderBy: { sortOrder: 'asc' } },
      odometer: { orderBy: { readingDate: 'desc' }, take: 10 },
      serviceLogs: { orderBy: { date: 'desc' }, include: { documents: true }, take: 50 },
      documents: { orderBy: { uploadedAt: 'desc' } },
      storage: { orderBy: { startDate: 'desc' } },
      compliance: true,
      tires: true,
      fuelLogs: { orderBy: { date: 'desc' }, take: 20 },
    },
  });
  if (!v) return null;

  const latest = v.odometer[0];
  const { miles, estimated } = estimateMiles(v, latest);
  const stored = v.status === 'in_storage';

  const items = v.serviceItems.map((it) => {
    const s = itemStatus(it, miles, stored, new Date(), v.generatorHours);
    return { item: it, status: s, label: humanDue(s, stored) };
  });
  const compliance = v.compliance
    .map((c) => ({ record: c, status: complianceStatus(c.expiresOn, c.reminderDays), label: COMPLIANCE_LABELS[c.type] || c.type }))
    .sort((a, b) => a.status.daysLeft - b.status.daysLeft);
  const state = rollupVehicleState(v.status, [...items.map((x) => x.status.state), ...compliance.map((c) => c.status.state)]);
  const openStorage = v.storage.find((s) => !s.endDate) || null;

  return { vehicle: v, currentMiles: miles, estimated, items, compliance, state, openStorage };
}
