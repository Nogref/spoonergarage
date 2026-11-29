import { prisma } from './prisma';

// Shared write operations used by both the web UI (server actions) and the
// Home Assistant integration API (/api/ha/v1/...). Keep business rules here so
// "log a service from an automation" behaves exactly like logging it in the app.

export class MutationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

async function requireVehicle(vehicleId: string) {
  const v = await prisma.vehicle.findUnique({ where: { id: vehicleId } });
  if (!v) throw new MutationError('Vehicle not found', 404);
  return v;
}

export async function recordOdometer(vehicleId: string, miles: number, opts: { date?: Date; note?: string | null; source?: string } = {}) {
  await requireVehicle(vehicleId);
  if (!Number.isFinite(miles) || miles <= 0) throw new MutationError('Odometer must be a positive number');
  return prisma.odometerReading.create({
    data: {
      vehicleId,
      miles: Math.round(miles),
      readingDate: opts.date ?? new Date(),
      source: opts.source ?? 'manual',
      note: opts.note ?? null,
    },
  });
}

export interface ServiceInput {
  serviceItemId?: string | null;
  /** Alternative to serviceItemId: match a schedule item by its name (case-insensitive). */
  serviceItemName?: string | null;
  description?: string | null;
  odometer?: number | null;
  cost?: number | null;
  vendor?: string | null;
  date?: Date | null;
  createdById?: string | null;
}

export async function recordService(vehicleId: string, input: ServiceInput) {
  await requireVehicle(vehicleId);
  let item = input.serviceItemId
    ? await prisma.serviceItem.findFirst({ where: { id: input.serviceItemId, vehicleId } })
    : null;
  if (input.serviceItemId && !item) throw new MutationError('Service item not found on this vehicle', 404);
  if (!item && input.serviceItemName) {
    const items = await prisma.serviceItem.findMany({ where: { vehicleId } });
    item = items.find((i) => i.type.toLowerCase() === input.serviceItemName!.trim().toLowerCase()) ?? null;
    if (!item) throw new MutationError(`No schedule item called "${input.serviceItemName}" on this vehicle`, 404);
  }
  const description = (input.description || '').trim();
  if (!description && !item) throw new MutationError('Give a description or pick a schedule item');

  const date = input.date ?? new Date();
  const odometer = input.odometer && input.odometer > 0 ? Math.round(input.odometer) : null;

  const log = await prisma.serviceLog.create({
    data: {
      vehicleId,
      serviceItemId: item?.id ?? null,
      description: description || item?.type || 'Service',
      odometer,
      cost: input.cost ?? null,
      vendor: input.vendor?.trim() || null,
      date,
      createdById: input.createdById ?? null,
    },
  });

  // Reset the item's clock so next-due recomputes from this service.
  if (item) {
    let lastDoneHours = item.lastDoneHours;
    if (item.intervalHours) {
      const veh = await prisma.vehicle.findUnique({ where: { id: vehicleId }, select: { generatorHours: true } });
      lastDoneHours = veh?.generatorHours ?? item.lastDoneHours;
    }
    await prisma.serviceItem.update({
      where: { id: item.id },
      data: { lastDoneDate: date, lastDoneMiles: odometer ?? item.lastDoneMiles, lastDoneHours },
    });
    // Clear any sent reminders for this item so it can re-notify next cycle.
    await prisma.reminder.deleteMany({ where: { serviceItemId: item.id } });
  }
  if (odometer) {
    await prisma.odometerReading.create({ data: { vehicleId, miles: odometer, readingDate: date, source: 'manual', note: 'from service log' } });
  }
  return log;
}

export interface FuelInput {
  gallons: number;
  totalCost?: number | null;
  odometer?: number | null;
  date?: Date | null;
}

export async function recordFuel(vehicleId: string, input: FuelInput) {
  await requireVehicle(vehicleId);
  if (!Number.isFinite(input.gallons) || input.gallons <= 0) throw new MutationError('Gallons must be a positive number');
  const date = input.date ?? new Date();
  const odometer = input.odometer && input.odometer > 0 ? Math.round(input.odometer) : null;
  const fill = await prisma.fuelLog.create({
    data: { vehicleId, gallons: input.gallons, odometer, totalCost: input.totalCost ?? null, date },
  });
  if (odometer) {
    await prisma.odometerReading.create({ data: { vehicleId, miles: odometer, readingDate: date, source: 'manual', note: 'from fuel log' } });
  }
  return fill;
}

export async function setGeneratorHours(vehicleId: string, hours: number) {
  await requireVehicle(vehicleId);
  if (!Number.isFinite(hours) || hours < 0) throw new MutationError('Generator hours must be zero or more');
  return prisma.vehicle.update({ where: { id: vehicleId }, data: { generatorHours: Math.round(hours) } });
}

const PREP_CHECKLIST = [
  'Battery on tender / disconnected',
  'Fuel stabilizer added, tank full',
  'Tires inflated / on jack stands',
  'Cover on',
  'Rodent deterrent placed',
];
const WAKE_CHECKLIST = ['Check tire pressure & age', 'Inspect fluids & belts', 'Test brakes', 'Short test drive'];

export async function setStorageMode(vehicleId: string, enterStorage: boolean) {
  await requireVehicle(vehicleId);
  if (enterStorage) {
    await prisma.vehicle.update({ where: { id: vehicleId }, data: { status: 'in_storage' } });
    const open = await prisma.storagePeriod.findFirst({ where: { vehicleId, endDate: null } });
    if (!open) {
      await prisma.storagePeriod.create({
        data: {
          vehicleId,
          prepChecklist: JSON.stringify(PREP_CHECKLIST.map((label) => ({ label, done: false }))),
          wakeChecklist: JSON.stringify(WAKE_CHECKLIST.map((label) => ({ label, done: false }))),
        },
      });
    }
  } else {
    await prisma.vehicle.update({ where: { id: vehicleId }, data: { status: 'active' } });
    const open = await prisma.storagePeriod.findFirst({ where: { vehicleId, endDate: null } });
    if (open) await prisma.storagePeriod.update({ where: { id: open.id }, data: { endDate: new Date() } });
  }
}
