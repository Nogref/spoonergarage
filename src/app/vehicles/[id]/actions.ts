'use server';

import fs from 'fs/promises';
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
    await prisma.serviceItem.update({
      where: { id: item.id },
      data: { lastDoneDate: date, lastDoneMiles: odometer ?? item.lastDoneMiles },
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
