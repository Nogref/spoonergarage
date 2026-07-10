'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, canEdit } from '@/lib/auth';
import { patchTripData } from '@/lib/trips';
import { emptyTrip } from '@/lib/trip-types';
import { CO_UT_AZ_TRIP } from '@/lib/trip-seed';

async function assertEdit() {
  const user = await getCurrentUser();
  if (!canEdit(user)) throw new Error('Not authorized');
}

function num(fd: FormData, k: string): number {
  return parseFloat(String(fd.get(k) || '').replace(/[^0-9.]/g, '')) || 0;
}
function str(fd: FormData, k: string): string {
  return String(fd.get(k) || '').trim();
}

export async function createTrip(formData: FormData) {
  await assertEdit();
  const name = str(formData, 'name');
  if (!name) return;
  const copy = String(formData.get('copy') || '') === 'yes';
  const count = await prisma.trip.count();
  const t = await prisma.trip.create({
    data: {
      name,
      subtitle: str(formData, 'subtitle') || null,
      startText: str(formData, 'startText') || null,
      durationText: str(formData, 'durationText') || null,
      status: 'planning',
      data: JSON.stringify(copy ? CO_UT_AZ_TRIP : emptyTrip()),
      sortOrder: count + 1,
    },
  });
  revalidatePath('/trips');
  redirect(`/trips/${t.id}`);
}

export async function deleteTrip(tripId: string) {
  await assertEdit();
  await prisma.trip.delete({ where: { id: tripId } }).catch(() => {});
  revalidatePath('/trips');
  redirect('/trips');
}

export async function updateTripMeta(tripId: string, formData: FormData) {
  const user = await getCurrentUser();
  if (!canEdit(user)) throw new Error('Not authorized');
  const vehicleIds = formData.getAll('vehicleIds').map(String).filter(Boolean);
  const isAdmin = user!.role === 'ADMIN';
  const data: any = {
    name: str(formData, 'name') || 'Trip',
    subtitle: str(formData, 'subtitle') || null,
    startText: str(formData, 'startText') || null,
    durationText: str(formData, 'durationText') || null,
    status: str(formData, 'status') || 'planning',
    vehicleIds: JSON.stringify(vehicleIds),
  };
  // Only admins can change trip visibility.
  if (isAdmin) {
    data.restricted = formData.get('restricted') === 'on';
    data.allowedUserIds = JSON.stringify(formData.getAll('allowedUserIds').map(String).filter(Boolean));
  }
  await prisma.trip.update({ where: { id: tripId }, data });
  revalidatePath(`/trips/${tripId}`);
  revalidatePath('/trips');
}

// ---- Expenses ----
export async function addExpense(tripId: string, formData: FormData) {
  await assertEdit();
  const amt = num(formData, 'amt');
  if (amt <= 0) return;
  await patchTripData(tripId, (d) => {
    d.expenses.push({
      id: Date.now(),
      cat: str(formData, 'cat') || 'Misc',
      amt,
      note: str(formData, 'note') || undefined,
      date: new Date().toLocaleDateString('en-US'),
    });
  });
  revalidatePath(`/trips/${tripId}`);
}

export async function deleteExpense(tripId: string, id: number) {
  await assertEdit();
  await patchTripData(tripId, (d) => { d.expenses = d.expenses.filter((e) => e.id !== id); });
  revalidatePath(`/trips/${tripId}`);
}

// ---- Packing checklists ----
export async function toggleCheck(tripId: string, key: string) {
  await assertEdit();
  await patchTripData(tripId, (d) => { d.checkState[key] = !d.checkState[key]; });
  revalidatePath(`/trips/${tripId}`);
}

export async function resetChecks(tripId: string) {
  await assertEdit();
  await patchTripData(tripId, (d) => { d.checkState = {}; });
  revalidatePath(`/trips/${tripId}`);
}

export async function addChecklistSection(tripId: string, formData: FormData) {
  await assertEdit();
  const section = str(formData, 'section');
  if (!section) return;
  await patchTripData(tripId, (d) => {
    if (!d.checklists.some((c) => c.section.toLowerCase() === section.toLowerCase())) {
      d.checklists.push({ section, items: [] });
    }
  });
  revalidatePath(`/trips/${tripId}`);
}

export async function addChecklistItem(tripId: string, section: string, formData: FormData) {
  await assertEdit();
  const item = str(formData, 'item');
  if (!item) return;
  await patchTripData(tripId, (d) => {
    const sec = d.checklists.find((c) => c.section === section);
    if (sec && !sec.items.some((i) => i.toLowerCase() === item.toLowerCase())) sec.items.push(item);
  });
  revalidatePath(`/trips/${tripId}`);
}

export async function deleteChecklistItem(tripId: string, section: string, item: string) {
  await assertEdit();
  await patchTripData(tripId, (d) => {
    const sec = d.checklists.find((c) => c.section === section);
    if (sec) sec.items = sec.items.filter((i) => i !== item);
    delete d.checkState[section + '|' + item];
  });
  revalidatePath(`/trips/${tripId}`);
}

export async function deleteChecklistSection(tripId: string, section: string) {
  await assertEdit();
  await patchTripData(tripId, (d) => {
    d.checklists = d.checklists.filter((c) => c.section !== section);
    for (const k of Object.keys(d.checkState)) if (k.startsWith(section + '|')) delete d.checkState[k];
  });
  revalidatePath(`/trips/${tripId}`);
}

// ---- Camp log ----
export async function setCampLog(tripId: string, stopId: string, field: 'visited' | 'rating' | 'note', value: string | boolean) {
  await assertEdit();
  await patchTripData(tripId, (d) => {
    d.campLog[stopId] = { ...(d.campLog[stopId] || {}), [field]: value };
  });
  revalidatePath(`/trips/${tripId}`);
}

// ---- Schedule ----
export async function addScheduleRow(tripId: string, formData: FormData) {
  await assertEdit();
  await patchTripData(tripId, (d) => {
    d.schedule.push({ ph: str(formData, 'ph') || String(d.schedule.length + 1), days: str(formData, 'days'), where: str(formData, 'where'), notes: str(formData, 'notes') });
  });
  revalidatePath(`/trips/${tripId}`);
}
export async function updateScheduleRow(tripId: string, index: number, formData: FormData) {
  await assertEdit();
  await patchTripData(tripId, (d) => {
    if (d.schedule[index]) d.schedule[index] = { ph: str(formData, 'ph'), days: str(formData, 'days'), where: str(formData, 'where'), notes: str(formData, 'notes') };
  });
  revalidatePath(`/trips/${tripId}`);
}
export async function deleteScheduleRow(tripId: string, index: number) {
  await assertEdit();
  await patchTripData(tripId, (d) => { d.schedule.splice(index, 1); });
  revalidatePath(`/trips/${tripId}`);
}

// ---- Budget ----
export async function addBudgetRow(tripId: string, formData: FormData) {
  await assertEdit();
  await patchTripData(tripId, (d) => {
    d.budget.push({ cat: str(formData, 'cat'), amount: num(formData, 'amount'), note: str(formData, 'note') || undefined });
  });
  revalidatePath(`/trips/${tripId}`);
}
export async function updateBudgetRow(tripId: string, index: number, formData: FormData) {
  await assertEdit();
  await patchTripData(tripId, (d) => {
    if (d.budget[index]) d.budget[index] = { cat: str(formData, 'cat'), amount: num(formData, 'amount'), note: str(formData, 'note') || undefined };
  });
  revalidatePath(`/trips/${tripId}`);
}
export async function deleteBudgetRow(tripId: string, index: number) {
  await assertEdit();
  await patchTripData(tripId, (d) => { d.budget.splice(index, 1); });
  revalidatePath(`/trips/${tripId}`);
}

// ---- Stops (map points) ----
export async function addStop(tripId: string, formData: FormData) {
  await assertEdit();
  await patchTripData(tripId, (d) => {
    d.stops.push({
      id: 'stop-' + Date.now(),
      type: (str(formData, 'type') as any) || 'park',
      name: str(formData, 'name') || 'New stop',
      lat: num(formData, 'lat'),
      lng: num(formData, 'lng'),
      tag: str(formData, 'tag') || undefined,
      body: str(formData, 'body') || '',
      warn: str(formData, 'warn') || undefined,
    });
  });
  revalidatePath(`/trips/${tripId}`);
}
export async function deleteStop(tripId: string, stopId: string) {
  await assertEdit();
  await patchTripData(tripId, (d) => { d.stops = d.stops.filter((s) => s.id !== stopId); });
  revalidatePath(`/trips/${tripId}`);
}

// ---- Route (which stops the line connects, and their order) ----

/** Seed explicit route flags from home+parks the first time the route is edited. */
function ensureRouteFlags(d: any) {
  if (!d.stops.some((s: any) => s.route === true)) {
    for (const s of d.stops) s.route = s.type === 'home' || s.type === 'park';
  }
}

export async function setStopRoute(tripId: string, stopId: string, on: boolean) {
  await assertEdit();
  await patchTripData(tripId, (d) => {
    ensureRouteFlags(d);
    const s = d.stops.find((x) => x.id === stopId);
    if (s) s.route = on;
  });
  revalidatePath(`/trips/${tripId}`);
}

export async function moveRoutedStop(tripId: string, stopId: string, dir: 'up' | 'down') {
  await assertEdit();
  await patchTripData(tripId, (d) => {
    ensureRouteFlags(d);
    const idx = d.stops.findIndex((x) => x.id === stopId);
    if (idx < 0 || !d.stops[idx].route) return;
    // find the previous/next routed stop's array index and swap
    let j = -1;
    if (dir === 'up') { for (let k = idx - 1; k >= 0; k--) if (d.stops[k].route) { j = k; break; } }
    else { for (let k = idx + 1; k < d.stops.length; k++) if (d.stops[k].route) { j = k; break; } }
    if (j >= 0) { const t = d.stops[idx]; d.stops[idx] = d.stops[j]; d.stops[j] = t; }
  });
  revalidatePath(`/trips/${tripId}`);
}
