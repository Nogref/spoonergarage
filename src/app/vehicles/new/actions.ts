'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, canEdit } from '@/lib/auth';

export async function createVehicle(formData: FormData) {
  const user = await getCurrentUser();
  if (!canEdit(user)) throw new Error('Not authorized');
  const name = String(formData.get('name') || '').trim();
  if (!name) return;
  const count = await prisma.vehicle.count();
  const v = await prisma.vehicle.create({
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
      winterizeMonth: formData.get('winterizeMonth') ? parseInt(String(formData.get('winterizeMonth')), 10) || null : null,
      dewinterizeMonth: formData.get('dewinterizeMonth') ? parseInt(String(formData.get('dewinterizeMonth')), 10) || null : null,
      sortOrder: count + 1,
    },
  });
  const oilMiles = formData.get('oilMiles') ? parseInt(String(formData.get('oilMiles')), 10) : 5000;
  const oilMonths = formData.get('oilMonths') ? parseInt(String(formData.get('oilMonths')), 10) : 12;
  await prisma.serviceItem.create({
    data: { vehicleId: v.id, type: 'Oil change', intervalMiles: oilMiles || null, intervalMonths: oilMonths || null, lastDoneDate: new Date() },
  });
  revalidatePath('/');
  redirect(`/vehicles/${v.id}`);
}
