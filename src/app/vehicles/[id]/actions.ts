'use server';

import fs from 'fs/promises';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, canEdit } from '@/lib/auth';
import { resolveWithin } from '@/lib/uploads';

async function assertCanEdit() {
  const user = await getCurrentUser();
  if (!canEdit(user)) throw new Error('Not authorized');
  return user!;
}

export async function updateOdometer(vehicleId: string, formData: FormData) {
  await assertCanEdit();
  const miles = parseInt(String(formData.get('miles') || '').replace(/[^0-9]/g, ''), 10);
  if (!Number.isFinite(miles) || miles <= 0) return;
  await prisma.odometerReading.create({ data: { vehicleId, miles, source: 'manual' } });
  revalidatePath(`/vehicles/${vehicleId}`);
  revalidatePath('/');
}

export async function logService(vehicleId: string, formData: FormData) {
  const user = await assertCanEdit();
  const serviceItemId = (formData.get('serviceItemId') as string) || null;
  const description = String(formData.get('description') || '').trim();
  const odoRaw = String(formData.get('odometer') || '').replace(/[^0-9]/g, '');
  const odometer = odoRaw ? parseInt(odoRaw, 10) : null;
  const costRaw = String(formData.get('cost') || '').replace(/[^0-9.]/g, '');
  const cost = costRaw ? parseFloat(costRaw) : null;
  const vendor = String(formData.get('vendor') || '').trim() || null;
  const dateStr = String(formData.get('date') || '');
  const date = dateStr ? new Date(dateStr) : new Date();

  if (!description && !serviceItemId) return;

  const item = serviceItemId ? await prisma.serviceItem.findUnique({ where: { id: serviceItemId } }) : null;

  await prisma.serviceLog.create({
    data: {
      vehicleId,
      serviceItemId: serviceItemId || null,
      description: description || item?.type || 'Service',
      odometer,
      cost,
      vendor,
      date,
      createdById: user.id,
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
  // Record odometer if provided.
  if (odometer) {
    await prisma.odometerReading.create({ data: { vehicleId, miles: odometer, readingDate: date, source: 'manual', note: 'from service log' } });
  }

  revalidatePath(`/vehicles/${vehicleId}`);
  revalidatePath('/');
}

export async function setStorage(vehicleId: string, enterStorage: boolean) {
  await assertCanEdit();
  if (enterStorage) {
    await prisma.vehicle.update({ where: { id: vehicleId }, data: { status: 'in_storage' } });
    const open = await prisma.storagePeriod.findFirst({ where: { vehicleId, endDate: null } });
    if (!open) {
      await prisma.storagePeriod.create({
        data: {
          vehicleId,
          prepChecklist: JSON.stringify([
            { label: 'Battery on tender / disconnected', done: false },
            { label: 'Fuel stabilizer added, tank full', done: false },
            { label: 'Tires inflated / on jack stands', done: false },
            { label: 'Cover on', done: false },
            { label: 'Rodent deterrent placed', done: false },
          ]),
          wakeChecklist: JSON.stringify([
            { label: 'Check tire pressure & age', done: false },
            { label: 'Inspect fluids & belts', done: false },
            { label: 'Test brakes', done: false },
            { label: 'Short test drive', done: false },
          ]),
        },
      });
    }
  } else {
    await prisma.vehicle.update({ where: { id: vehicleId }, data: { status: 'active' } });
    const open = await prisma.storagePeriod.findFirst({ where: { vehicleId, endDate: null } });
    if (open) await prisma.storagePeriod.update({ where: { id: open.id }, data: { endDate: new Date() } });
  }
  revalidatePath(`/vehicles/${vehicleId}`);
  revalidatePath('/');
}

export async function updateVehicle(vehicleId: string, formData: FormData) {
  await assertCanEdit();
  const name = String(formData.get('name') || '').trim();
  if (!name) return;
  await prisma.vehicle.update({
    where: { id: vehicleId },
    data: {
      name,
      year: formData.get('year') ? parseInt(String(formData.get('year')), 10) || null : null,
      make: String(formData.get('make') || '') || null,
      model: String(formData.get('model') || '') || null,
      trim: String(formData.get('trim') || '') || null,
      color: String(formData.get('color') || '') || null,
      vin: String(formData.get('vin') || '').trim().toUpperCase() || null,
      engine: String(formData.get('engine') || '') || null,
      avgMilesPerYear: formData.get('avg') ? parseInt(String(formData.get('avg')), 10) || 6000 : 6000,
      isRv: formData.get('isRv') === 'on',
      winterizeMonth: intOrNull(formData, 'winterizeMonth'),
      dewinterizeMonth: intOrNull(formData, 'dewinterizeMonth'),
    },
  });
  revalidatePath(`/vehicles/${vehicleId}`);
  revalidatePath('/');
  redirect(`/vehicles/${vehicleId}`);
}

export async function deleteVehicle(vehicleId: string) {
  await assertCanEdit();
  // Remove uploaded files for this vehicle from disk (photos + documents).
  const dir = resolveWithin(vehicleId);
  await prisma.vehicle.delete({ where: { id: vehicleId } }).catch(() => {});
  if (dir) await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  revalidatePath('/');
  redirect('/');
}

export async function deleteDocument(vehicleId: string, documentId: string) {
  await assertCanEdit();
  const doc = await prisma.document.findUnique({ where: { id: documentId } });
  if (doc && doc.vehicleId === vehicleId) {
    const abs = resolveWithin(doc.storedPath);
    if (abs) await fs.unlink(abs).catch(() => {});
    await prisma.document.delete({ where: { id: documentId } });
    revalidatePath(`/vehicles/${vehicleId}`);
  }
}

// ---- Maintenance schedule editing ----

function intOrNull(fd: FormData, key: string): number | null {
  const raw = String(fd.get(key) || '').replace(/[^0-9]/g, '');
  return raw ? parseInt(raw, 10) : null;
}

export async function addServiceItem(vehicleId: string, formData: FormData) {
  await assertCanEdit();
  const type = String(formData.get('type') || '').trim();
  if (!type) return;
  const intervalMiles = intOrNull(formData, 'intervalMiles');
  const intervalMonths = intOrNull(formData, 'intervalMonths');
  const intervalHours = intOrNull(formData, 'intervalHours');
  const veh = await prisma.vehicle.findUnique({ where: { id: vehicleId }, select: { generatorHours: true } });
  const latest = await prisma.odometerReading.findFirst({ where: { vehicleId }, orderBy: { readingDate: 'desc' } });
  const count = await prisma.serviceItem.count({ where: { vehicleId } });
  await prisma.serviceItem.create({
    data: {
      vehicleId,
      type,
      category: intervalHours ? 'rv' : /tire/i.test(type) ? 'tires' : 'maintenance',
      intervalMiles,
      intervalMonths,
      intervalHours,
      lastDoneDate: new Date(),
      lastDoneMiles: latest?.miles ?? null,
      lastDoneHours: intervalHours ? veh?.generatorHours ?? null : null,
      sortOrder: count,
    },
  });
  revalidatePath(`/vehicles/${vehicleId}`);
  revalidatePath('/');
}

export async function updateServiceItem(vehicleId: string, itemId: string, formData: FormData) {
  await assertCanEdit();
  const type = String(formData.get('type') || '').trim();
  await prisma.serviceItem.update({
    where: { id: itemId },
    data: {
      ...(type ? { type } : {}),
      intervalMiles: intOrNull(formData, 'intervalMiles'),
      intervalMonths: intOrNull(formData, 'intervalMonths'),
      intervalHours: intOrNull(formData, 'intervalHours'),
    },
  });
  revalidatePath(`/vehicles/${vehicleId}`);
  revalidatePath('/');
}

export async function updateGeneratorHours(vehicleId: string, formData: FormData) {
  await assertCanEdit();
  const hours = intOrNull(formData, 'hours');
  if (hours === null) return;
  await prisma.vehicle.update({ where: { id: vehicleId }, data: { generatorHours: hours } });
  revalidatePath(`/vehicles/${vehicleId}`);
  revalidatePath('/');
}

const RV_DEFAULTS: { type: string; intervalHours?: number; intervalMonths?: number }[] = [
  { type: 'Generator oil (Onan)', intervalHours: 150, intervalMonths: 12 },
  { type: 'Generator air filter', intervalHours: 300, intervalMonths: 24 },
  { type: 'Propane system leak check', intervalMonths: 12 },
  { type: 'Fresh water tank sanitize', intervalMonths: 6 },
  { type: 'Water heater anode rod', intervalMonths: 12 },
  { type: 'Roof & seals inspection', intervalMonths: 6 },
  { type: 'Wheel bearing repack', intervalMonths: 24 },
];

export async function addRvDefaults(vehicleId: string) {
  await assertCanEdit();
  await prisma.vehicle.update({ where: { id: vehicleId }, data: { isRv: true } });
  const existing = await prisma.serviceItem.findMany({ where: { vehicleId }, select: { type: true } });
  const have = new Set(existing.map((e) => e.type.toLowerCase()));
  let sort = await prisma.serviceItem.count({ where: { vehicleId } });
  for (const d of RV_DEFAULTS) {
    if (have.has(d.type.toLowerCase())) continue;
    await prisma.serviceItem.create({
      data: {
        vehicleId,
        type: d.type,
        category: 'rv',
        intervalHours: d.intervalHours ?? null,
        intervalMonths: d.intervalMonths ?? null,
        lastDoneDate: new Date(),
        sortOrder: sort++,
      },
    });
  }
  revalidatePath(`/vehicles/${vehicleId}`);
  revalidatePath('/');
}

export async function deleteServiceItem(vehicleId: string, itemId: string) {
  await assertCanEdit();
  await prisma.serviceItem.delete({ where: { id: itemId } }).catch(() => {});
  revalidatePath(`/vehicles/${vehicleId}`);
  revalidatePath('/');
}

// ---- Fuel log ----
export async function addFuelLog(vehicleId: string, formData: FormData) {
  await assertCanEdit();
  const gallons = parseFloat(String(formData.get('gallons') || '').replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(gallons) || gallons <= 0) return;
  const odoRaw = String(formData.get('odometer') || '').replace(/[^0-9]/g, '');
  const odometer = odoRaw ? parseInt(odoRaw, 10) : null;
  const costRaw = String(formData.get('totalCost') || '').replace(/[^0-9.]/g, '');
  const totalCost = costRaw ? parseFloat(costRaw) : null;
  const dateStr = String(formData.get('date') || '');
  const date = dateStr ? new Date(dateStr) : new Date();
  await prisma.fuelLog.create({ data: { vehicleId, gallons, odometer, totalCost, date } });
  if (odometer) await prisma.odometerReading.create({ data: { vehicleId, miles: odometer, readingDate: date, source: 'manual', note: 'from fuel log' } });
  revalidatePath(`/vehicles/${vehicleId}`);
  revalidatePath('/');
}

export async function deleteFuelLog(vehicleId: string, id: string) {
  await assertCanEdit();
  await prisma.fuelLog.delete({ where: { id } }).catch(() => {});
  revalidatePath(`/vehicles/${vehicleId}`);
}

// ---- Registration / insurance / inspection ----

export async function saveCompliance(vehicleId: string, complianceId: string | null, formData: FormData) {
  await assertCanEdit();
  const type = String(formData.get('type') || 'registration');
  const provider = String(formData.get('provider') || '').trim() || null;
  const policyNumber = String(formData.get('policyNumber') || '').trim() || null;
  const expiresStr = String(formData.get('expiresOn') || '');
  if (!expiresStr) return;
  const expiresOn = new Date(expiresStr);
  const reminderDays = intOrNull(formData, 'reminderDays') ?? 30;
  if (complianceId) {
    await prisma.compliance.update({ where: { id: complianceId }, data: { type, provider, policyNumber, expiresOn, reminderDays } });
    await prisma.reminder.deleteMany({ where: { refKey: `compliance:${complianceId}` } });
  } else {
    await prisma.compliance.create({ data: { vehicleId, type, provider, policyNumber, expiresOn, reminderDays } });
  }
  revalidatePath(`/vehicles/${vehicleId}`);
}

export async function deleteCompliance(vehicleId: string, complianceId: string) {
  await assertCanEdit();
  await prisma.reminder.deleteMany({ where: { refKey: `compliance:${complianceId}` } });
  await prisma.compliance.delete({ where: { id: complianceId } }).catch(() => {});
  revalidatePath(`/vehicles/${vehicleId}`);
}

export async function toggleChecklistItem(vehicleId: string, storageId: string, which: 'prep' | 'wake', index: number) {
  await assertCanEdit();
  const sp = await prisma.storagePeriod.findUnique({ where: { id: storageId } });
  if (!sp) return;
  const field = which === 'prep' ? 'prepChecklist' : 'wakeChecklist';
  const list = JSON.parse((sp as any)[field] || '[]') as { label: string; done: boolean }[];
  if (list[index]) list[index].done = !list[index].done;
  await prisma.storagePeriod.update({ where: { id: storageId }, data: { [field]: JSON.stringify(list) } });
  revalidatePath(`/vehicles/${vehicleId}`);
}
