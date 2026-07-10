'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, canEdit } from '@/lib/auth';
import { patchTripData, parseTripData } from '@/lib/trips';
import { emptyTrip, routedStops, jeepBases, jeepStopsForBase, type RouteMode, type RouteLeg, type RouteGroup, type TripStop, type Connector } from '@/lib/trip-types';
import { CO_UT_AZ_TRIP } from '@/lib/trip-seed';

async function assertEdit() {
  const user = await getCurrentUser();
  if (!canEdit(user)) throw new Error('Not authorized');
}

function num(fd: FormData, k: string): number {
  return parseFloat(String(fd.get(k) || '').replace(/[^0-9.]/g, '')) || 0;
}
/** Signed decimal — for coordinates, which need to keep their minus sign (unlike money/miles). */
function coord(fd: FormData, k: string): number {
  const v = parseFloat(String(fd.get(k) || '').trim());
  return Number.isFinite(v) ? v : 0;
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
    const stopId = str(formData, 'stopId') || undefined;
    const base = stopId ? d.stops.find((s) => s.id === stopId) : undefined;
    d.schedule.push({
      ph: str(formData, 'ph') || String(d.schedule.length + 1),
      days: str(formData, 'days'),
      where: str(formData, 'where') || base?.name || '',
      notes: str(formData, 'notes'),
      stopId,
    });
  });
  revalidatePath(`/trips/${tripId}`);
}
export async function updateScheduleRow(tripId: string, index: number, formData: FormData) {
  await assertEdit();
  await patchTripData(tripId, (d) => {
    if (!d.schedule[index]) return;
    const stopId = str(formData, 'stopId') || undefined;
    const base = stopId ? d.stops.find((s) => s.id === stopId) : undefined;
    d.schedule[index] = {
      ph: str(formData, 'ph'),
      days: str(formData, 'days'),
      where: str(formData, 'where') || base?.name || '',
      notes: str(formData, 'notes'),
      stopId,
    };
  });
  revalidatePath(`/trips/${tripId}`);
}
export async function deleteScheduleRow(tripId: string, index: number) {
  await assertEdit();
  await patchTripData(tripId, (d) => { d.schedule.splice(index, 1); });
  revalidatePath(`/trips/${tripId}`);
}
export async function moveScheduleRow(tripId: string, index: number, dir: 'up' | 'down') {
  await assertEdit();
  await patchTripData(tripId, (d) => {
    const j = dir === 'up' ? index - 1 : index + 1;
    if (j < 0 || j >= d.schedule.length) return;
    const t = d.schedule[index]; d.schedule[index] = d.schedule[j]; d.schedule[j] = t;
  });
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

/** The cached road routes no longer match the stops — flag both so the UI prompts a recalc. */
function markRouteStale(d: any) {
  if (d.routeInfo) d.routeInfo.stale = true;
  if (d.routeInfoJeep) d.routeInfoJeep.stale = true;
}

export async function addStop(tripId: string, formData: FormData) {
  await assertEdit();
  await patchTripData(tripId, (d) => {
    d.stops.push({
      id: 'stop-' + Date.now(),
      type: (str(formData, 'type') as any) || 'park',
      name: str(formData, 'name') || 'New stop',
      lat: coord(formData, 'lat'),
      lng: coord(formData, 'lng'),
      tag: str(formData, 'tag') || undefined,
      body: str(formData, 'body') || '',
      warn: str(formData, 'warn') || undefined,
      groupId: str(formData, 'groupId') || undefined,
    });
    markRouteStale(d);
  });
  revalidatePath(`/trips/${tripId}`);
}
export async function updateStop(tripId: string, stopId: string, formData: FormData) {
  await assertEdit();
  await patchTripData(tripId, (d) => {
    const s = d.stops.find((x) => x.id === stopId);
    if (!s) return;
    const name = str(formData, 'name');
    const lat = coord(formData, 'lat');
    const lng = coord(formData, 'lng');
    if (name) s.name = name;
    if (str(formData, 'type')) s.type = str(formData, 'type') as any;
    if (lat) s.lat = lat;
    if (lng) s.lng = lng;
    s.tag = str(formData, 'tag') || undefined;
    s.body = str(formData, 'body') || '';
    s.warn = str(formData, 'warn') || undefined;
    markRouteStale(d); // type/coords may have moved — flag routes for recalc
  });
  revalidatePath(`/trips/${tripId}`);
}

export async function deleteStop(tripId: string, stopId: string) {
  await assertEdit();
  await patchTripData(tripId, (d) => {
    d.stops = d.stops.filter((s) => s.id !== stopId);
    for (const s of d.stops) if (s.groupId === stopId) s.groupId = undefined; // orphaned children go top-level
    markRouteStale(d);
  });
  revalidatePath(`/trips/${tripId}`);
}

/** Reorder a place among its siblings (same base group). Moving a base reorders the base camps
 *  (and the RV route); moving a nested place reorders it within its base's day-trip order. */
export async function moveStop(tripId: string, stopId: string, dir: 'up' | 'down') {
  await assertEdit();
  await patchTripData(tripId, (d) => {
    const idx = d.stops.findIndex((s) => s.id === stopId);
    if (idx < 0) return;
    const level = d.stops[idx].groupId || '';
    const sameLevel = (o: any) => (o.groupId || '') === level;
    let j = -1;
    if (dir === 'up') { for (let k = idx - 1; k >= 0; k--) if (sameLevel(d.stops[k])) { j = k; break; } }
    else { for (let k = idx + 1; k < d.stops.length; k++) if (sameLevel(d.stops[k])) { j = k; break; } }
    if (j >= 0) { const t = d.stops[idx]; d.stops[idx] = d.stops[j]; d.stops[j] = t; markRouteStale(d); }
  });
  revalidatePath(`/trips/${tripId}`);
}

// ---- Grouping (nest day-trip spots under a base camp) ----

/** Assign a stop to a base camp (groupId), or pass null to move it back to the top level. */
export async function setStopGroup(tripId: string, stopId: string, groupId: string | null) {
  await assertEdit();
  await patchTripData(tripId, (d) => {
    const s = d.stops.find((x) => x.id === stopId);
    if (!s) return;
    if (!groupId || groupId === stopId) { s.groupId = undefined; return; }
    const target = d.stops.find((x) => x.id === groupId);
    if (!target || target.groupId) return; // only nest under a top-level base (keeps it one level deep)
    // If this stop was itself a base, release its children to the top level first.
    for (const c of d.stops) if (c.groupId === stopId) c.groupId = undefined;
    s.groupId = groupId;
  });
  revalidatePath(`/trips/${tripId}`);
}

function haversineMi(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 3958.8, toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** One-click: nest every other place under its nearest region base (home + park stops). */
export async function autoGroupStops(tripId: string) {
  await assertEdit();
  await patchTripData(tripId, (d) => {
    const bases = d.stops.filter((s) => s.type === 'park' || s.type === 'home');
    if (bases.length === 0) return;
    for (const s of d.stops) {
      if (s.type === 'park' || s.type === 'home') { s.groupId = undefined; continue; }
      let best: string | undefined; let bestD = Infinity;
      for (const b of bases) { const dd = haversineMi(s, b); if (dd < bestD) { bestD = dd; best = b.id; } }
      s.groupId = best;
    }
  });
  revalidatePath(`/trips/${tripId}`);
}

// ---- Route (which stops each line connects, and their order) ----

const routeKey = (mode: RouteMode) => (mode === 'jeep' ? 'routeJeep' : 'route');

/** Seed explicit flags the first time a route is edited: RV → home+parks; Jeep → jeep-only spots. */
function ensureRouteFlags(d: any, mode: RouteMode) {
  const key = routeKey(mode);
  if (!d.stops.some((s: any) => s[key] === true)) {
    for (const s of d.stops) s[key] = mode === 'jeep' ? s.type === 'jeep' : (s.type === 'home' || s.type === 'park');
  }
}

/** Flag the cached geometry for one mode as out of date. */
function markRouteStaleMode(d: any, mode: RouteMode) {
  const info = mode === 'jeep' ? d.routeInfoJeep : d.routeInfo;
  if (info) info.stale = true;
}

export async function setStopRoute(tripId: string, stopId: string, on: boolean, mode: RouteMode = 'rv') {
  await assertEdit();
  const key = routeKey(mode);
  await patchTripData(tripId, (d) => {
    ensureRouteFlags(d, mode);
    const s = d.stops.find((x) => x.id === stopId);
    if (s) (s as any)[key] = on;
    markRouteStaleMode(d, mode);
  });
  revalidatePath(`/trips/${tripId}`);
}

export async function moveRoutedStop(tripId: string, stopId: string, dir: 'up' | 'down', mode: RouteMode = 'rv') {
  await assertEdit();
  const key = routeKey(mode);
  await patchTripData(tripId, (d) => {
    ensureRouteFlags(d, mode);
    const on = (s: any) => s[key] === true;
    const idx = d.stops.findIndex((x) => x.id === stopId);
    if (idx < 0 || !on(d.stops[idx])) return;
    // find the previous/next routed stop's array index and swap
    let j = -1;
    if (dir === 'up') { for (let k = idx - 1; k >= 0; k--) if (on(d.stops[k])) { j = k; break; } }
    else { for (let k = idx + 1; k < d.stops.length; k++) if (on(d.stops[k])) { j = k; break; } }
    if (j >= 0) { const t = d.stops[idx]; d.stops[idx] = d.stops[j]; d.stops[j] = t; }
    markRouteStaleMode(d, mode);
  });
  revalidatePath(`/trips/${tripId}`);
}

// ---- Road routing (OpenRouteService) ----

/** Winnebago Sunstar LX 30T + flat-towed Wrangler — biases the RV route toward RV-legal roads.
 *  Dimensions in metres / tonnes. Override per-trip later via meta if needed. */
const RV_RESTRICTIONS = { length: 14.0, width: 2.6, height: 3.7, weight: 12.0 };

type RouteResult = { ok: true; totalMiles: number; totalMinutes: number; legs: number; skipped: string[]; groups?: number } | { ok: false; error: string };
type OrsOk = { ok: true; geometry: [number, number][]; legs: RouteLeg[]; totalMiles: number; totalMinutes: number; skipped: string[]; connectors: Connector[] };
type OrsErr = { ok: false; error: string; reason: 'network' | 'http' | 'unroutable' };

const M_PER_MILE = 1609.34;

/** Nearest vertex on the route geometry to a point — where the drivable route gets closest. */
function nearestOnGeom(geom: [number, number][], lat: number, lng: number): [number, number] {
  let best = geom[0]; let bd = Infinity;
  for (const p of geom) { const d = (p[0] - lat) ** 2 + (p[1] - lng) ** 2; if (d < bd) { bd = d; best = p; } }
  return best;
}

/** Call OpenRouteService for one ordered list of stops. Unroutable off-grid pins (ORS error 2010) are
 *  dropped, retried, and returned as dotted "connectors" from the nearest road point to the real coord. */
async function orsDirections(profile: string, ptsIn: TripStop[], rvOptions: any, key: string): Promise<OrsOk | OrsErr> {
  const pts = [...ptsIn];
  const dropped: TripStop[] = [];
  let feat: any = null;
  for (let attempt = 0; attempt <= ptsIn.length && pts.length >= 2; attempt++) {
    const body: any = { coordinates: pts.map((s) => [s.lng, s.lat]), geometry_simplify: true, instructions: true, radiuses: pts.map(() => 350) };
    if (rvOptions) body.options = rvOptions;

    let res: Response;
    try {
      res = await fetch(`https://api.openrouteservice.org/v2/directions/${profile}/geojson`, {
        method: 'POST',
        headers: { Authorization: key, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch {
      return { ok: false, error: 'Could not reach the routing service — check the server’s internet access.', reason: 'network' };
    }

    if (res.ok) { const json: any = await res.json().catch(() => null); feat = json?.features?.[0]; break; }

    const txt = await res.text().catch(() => '');
    let code: number | null = null; let badIdx: number | null = null;
    try { const j = JSON.parse(txt); code = j?.error?.code ?? null; const mm = /coordinate (\d+)/.exec(j?.error?.message || ''); if (mm) badIdx = parseInt(mm[1], 10); } catch { /* not JSON */ }
    if (code === 2010 && badIdx !== null && badIdx >= 0 && badIdx < pts.length && pts.length > 2) {
      const d = pts.splice(badIdx, 1)[0];
      if (d && !dropped.some((x) => x.id === d.id)) dropped.push(d);
      continue;
    }
    return { ok: false, error: `Routing failed (${res.status}). ${txt.slice(0, 160)}`, reason: 'http' };
  }

  const coords: number[][] = feat?.geometry?.coordinates || [];
  if (!feat || coords.length < 2) return { ok: false, error: 'Couldn’t build a route — too many of these stops are off-grid with no nearby road.', reason: 'unroutable' };

  const geometry: [number, number][] = coords.map((c) => [c[1], c[0]]);
  const segs: any[] = feat.properties?.segments || [];
  const legs: RouteLeg[] = segs.map((sg, i) => ({
    from: pts[i]?.name || '',
    to: pts[i + 1]?.name || '',
    miles: Math.round((sg.distance || 0) / M_PER_MILE),
    minutes: Math.round((sg.duration || 0) / 60),
  }));
  // Totals come from the route summary (always present), not summed rounded legs — this is the zero-miles fix.
  const summary = feat.properties?.summary || {};
  const totalMiles = Math.round((summary.distance || legs.reduce((s, l) => s + l.miles * M_PER_MILE, 0)) / M_PER_MILE);
  const totalMinutes = Math.round((summary.duration || legs.reduce((s, l) => s + l.minutes * 60, 0)) / 60);
  const connectors: Connector[] = dropped.map((d) => [nearestOnGeom(geometry, d.lat, d.lng), [d.lat, d.lng]]);
  return { ok: true, geometry, legs, totalMiles, totalMinutes, skipped: dropped.map((d) => d.name), connectors };
}

export async function recalcRoute(tripId: string, mode: RouteMode = 'rv'): Promise<RouteResult> {
  await assertEdit();
  const key = process.env.ORS_API_KEY;
  if (!key) return { ok: false, error: 'No routing key set. Add ORS_API_KEY to the app’s environment (free key at openrouteservice.org), then restart the container.' };

  const trip = await prisma.trip.findUnique({ where: { id: tripId } });
  if (!trip) return { ok: false, error: 'Trip not found.' };
  const data = parseTripData(trip.data);
  const today = new Date().toISOString().slice(0, 10);

  if (mode === 'jeep') {
    // One day-trip loop per base camp: base → its Wrangler stops → back to base. So each region's
    // driving stays local instead of one line zig-zagging across the whole state.
    const bases = jeepBases(data.stops);
    if (bases.length === 0) return { ok: false, error: 'No Jeep day-trips are set up yet. In the Camps tab, nest a spot under a base camp and tag it “Jeep”.' };

    const groups: RouteGroup[] = [];
    const skipped: string[] = [];
    for (const base of bases) {
      const kids = jeepStopsForBase(data.stops, base.id);
      const loop = [base, ...kids, base]; // out through the day-trips and back to camp
      const r = await orsDirections('driving-car', loop, null, key);
      if (r.ok) {
        r.skipped.forEach((n) => { if (!skipped.includes(n)) skipped.push(n); });
        groups.push({ baseId: base.id, baseName: base.name, geometry: r.geometry, legs: r.legs, totalMiles: r.totalMiles, totalMinutes: r.totalMinutes, connectors: r.connectors });
      } else if (r.reason === 'unroutable') {
        // No drivable loop (all day-trips off-grid). Keep the base pin and dot straight to each spot.
        const connectors: Connector[] = kids.map((k) => [[base.lat, base.lng], [k.lat, k.lng]]);
        groups.push({ baseId: base.id, baseName: base.name, geometry: [], legs: [], totalMiles: 0, totalMinutes: 0, connectors });
        kids.forEach((k) => { if (!skipped.includes(k.name)) skipped.push(k.name); });
      } else {
        return { ok: false, error: r.error }; // network/http failure — surface it
      }
    }
    if (groups.length === 0) return { ok: false, error: 'Couldn’t route any day-trip loops — the tagged spots are all off-grid with no nearby road.' };

    const totalMiles = groups.reduce((s, g) => s + g.totalMiles, 0);
    const totalMinutes = groups.reduce((s, g) => s + g.totalMinutes, 0);
    await patchTripData(tripId, (d) => {
      d.routeJeepGroups = groups;
      d.routeInfoJeep = { totalMiles, totalMinutes, profile: 'Wrangler (per-base loops)', computedAt: today, stale: false };
    });
    revalidatePath(`/trips/${tripId}`);
    return { ok: true, totalMiles, totalMinutes, legs: groups.reduce((s, g) => s + g.legs.length, 0), skipped, groups: groups.length };
  }

  // RV: one loop through the base camps, returning home.
  const pts = [...routedStops(data.stops)];
  const home = data.stops.find((s) => s.type === 'home');
  if (home && pts.length && pts[0].id === home.id && pts[pts.length - 1].id !== home.id) pts.push(home);
  if (pts.length < 2) return { ok: false, error: 'Put at least two stops on the RV route first (Edit route or the Camps tab).' };

  const r = await orsDirections('driving-hgv', pts, { vehicle_type: 'hgv', profile_params: { restrictions: RV_RESTRICTIONS } }, key);
  if (!r.ok) return { ok: false, error: r.error };

  await patchTripData(tripId, (d) => {
    d.routeGeometry = r.geometry;
    d.routeLegs = r.legs;
    d.routeConnectors = r.connectors;
    d.routeInfo = { totalMiles: r.totalMiles, totalMinutes: r.totalMinutes, profile: 'RV (truck profile)', computedAt: today, stale: false };
  });
  revalidatePath(`/trips/${tripId}`);
  return { ok: true, totalMiles: r.totalMiles, totalMinutes: r.totalMinutes, legs: r.legs.length, skipped: r.skipped };
}
