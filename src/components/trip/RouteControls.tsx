'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Route, Loader2, RefreshCw, AlertTriangle, Clock, Milestone, Truck, Compass } from 'lucide-react';
import { recalcRoute } from '@/app/trips/actions';
import { driveTime, routedStops, jeepBases, RV_LINE_COLOR, JEEP_LINE_COLOR, type TripData, type RouteInfo, type RouteLeg, type RouteGroup } from '@/lib/trip-types';

/* ---- RV route (one loop through the base camps) ---- */
function RvRouteCard({ tripId, info, legs, hasStops, editable }: { tripId: string; info?: RouteInfo; legs: RouteLeg[]; hasStops: boolean; editable: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const hasRoute = !!info;

  async function run() {
    setLoading(true); setErr(null); setNote(null);
    try {
      const r = await recalcRoute(tripId, 'rv');
      if (!r.ok) setErr(r.error);
      else if (r.skipped.length) setNote(`Skipped ${r.skipped.length} off-grid ${r.skipped.length === 1 ? 'spot' : 'spots'} with no nearby road: ${r.skipped.join(', ')}.`);
    } catch { setErr('Something went wrong calculating the route.'); }
    finally { setLoading(false); router.refresh(); }
  }

  if (!hasRoute && !hasStops && !editable) return null;

  return (
    <div className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-300">
            <span className="h-2.5 w-4 rounded-full" style={{ background: RV_LINE_COLOR }} />
            <Truck className="h-4 w-4 text-slate-400" /> RV route
          </h3>
          {hasRoute ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <span className="inline-flex items-center gap-1.5 font-bold text-slate-100"><Milestone className="h-4 w-4 text-slate-500" />{info!.totalMiles.toLocaleString()} mi</span>
              <span className="inline-flex items-center gap-1.5 font-bold text-slate-100"><Clock className="h-4 w-4 text-slate-500" />{driveTime(info!.totalMinutes)} driving</span>
              <span className="text-xs text-slate-500">{info!.profile} · updated {info!.computedAt}</span>
            </div>
          ) : (
            <p className="mt-1 text-xs text-slate-500">Base-camp to base-camp along real roads, sized for the Winnebago. {hasStops ? 'Calculate it once and it’s saved for offline.' : 'Add base camps first (Edit route or the Camps tab).'}</p>
          )}
        </div>
        {editable && (
          <button onClick={run} disabled={loading || (!hasRoute && !hasStops)} className="btn-ghost !px-3 !py-1.5 text-xs disabled:opacity-40">
            {loading ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Routing…</> : hasRoute ? <><RefreshCw className="h-3.5 w-3.5" /> Recalculate</> : <><Route className="h-3.5 w-3.5" /> Calculate</>}
          </button>
        )}
      </div>

      {info?.stale && hasRoute && <div className="mt-3 flex items-center gap-2 rounded-lg border border-soon/30 bg-soon/10 px-3 py-2 text-xs text-soon"><AlertTriangle className="h-3.5 w-3.5 shrink-0" /> Stops changed since this was built — recalculate to update it.</div>}
      {err && <div className="mt-3 flex items-start gap-2 rounded-lg border border-over/30 bg-over/10 px-3 py-2 text-xs text-over"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> <span>{err}</span></div>}
      {note && <div className="mt-3 flex items-start gap-2 rounded-lg border border-white/10 bg-ink-900 px-3 py-2 text-xs text-slate-400"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-soon" /> <span>{note}</span></div>}

      {hasRoute && legs.length > 0 && (
        <div className="mt-3 divide-y divide-white/5 border-t border-white/5">
          {legs.map((l, i) => (
            <div key={i} className="flex items-center justify-between gap-3 py-2 text-sm">
              <div className="flex min-w-0 items-center gap-2 text-slate-300">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded bg-ink-800 text-[11px] font-bold" style={{ color: RV_LINE_COLOR }}>{i + 1}</span>
                <span className="truncate">{l.from} <span className="text-slate-600">→</span> {l.to}</span>
              </div>
              <div className="shrink-0 text-right tabular-nums text-slate-400"><span className="font-semibold text-slate-200">{driveTime(l.minutes)}</span> · {l.miles} mi</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---- Wrangler route (one day-trip loop per base camp) ---- */
function JeepRouteCard({ tripId, info, groups, hasStops, editable }: { tripId: string; info?: RouteInfo; groups: RouteGroup[]; hasStops: boolean; editable: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const hasRoute = !!info && groups.length > 0;

  async function run() {
    setLoading(true); setErr(null); setNote(null);
    try {
      const r = await recalcRoute(tripId, 'jeep');
      if (!r.ok) setErr(r.error);
      else if (r.skipped.length) setNote(`${r.groups} day-trip ${r.groups === 1 ? 'loop' : 'loops'} routed. Skipped ${r.skipped.length} off-grid ${r.skipped.length === 1 ? 'spot' : 'spots'} (navigate those by GPX): ${r.skipped.join(', ')}.`);
    } catch { setErr('Something went wrong calculating the route.'); }
    finally { setLoading(false); router.refresh(); }
  }

  if (!hasRoute && !hasStops && !editable) return null;

  return (
    <div className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-300">
            <span className="h-2.5 w-4 rounded-full" style={{ background: JEEP_LINE_COLOR }} />
            <Compass className="h-4 w-4 text-slate-400" /> Wrangler day-trips
          </h3>
          {hasRoute ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <span className="inline-flex items-center gap-1.5 font-bold text-slate-100"><Milestone className="h-4 w-4 text-slate-500" />{info!.totalMiles.toLocaleString()} mi</span>
              <span className="inline-flex items-center gap-1.5 font-bold text-slate-100"><Clock className="h-4 w-4 text-slate-500" />{driveTime(info!.totalMinutes)} driving</span>
              <span className="text-xs text-slate-500">{groups.length} base {groups.length === 1 ? 'loop' : 'loops'} · updated {info!.computedAt}</span>
            </div>
          ) : (
            <p className="mt-1 text-xs text-slate-500">A separate day-trip loop from each base camp, so the Jeep route stays local to where you’re parked. {hasStops ? 'Calculate it once and it’s saved for offline.' : 'Nest a Jeep spot under a base camp in the Camps tab first.'}</p>
          )}
        </div>
        {editable && (
          <button onClick={run} disabled={loading || (!hasRoute && !hasStops)} className="btn-ghost !px-3 !py-1.5 text-xs disabled:opacity-40">
            {loading ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Routing…</> : hasRoute ? <><RefreshCw className="h-3.5 w-3.5" /> Recalculate</> : <><Route className="h-3.5 w-3.5" /> Calculate</>}
          </button>
        )}
      </div>

      {info?.stale && hasRoute && <div className="mt-3 flex items-center gap-2 rounded-lg border border-soon/30 bg-soon/10 px-3 py-2 text-xs text-soon"><AlertTriangle className="h-3.5 w-3.5 shrink-0" /> Stops changed since this was built — recalculate to update it.</div>}
      {err && <div className="mt-3 flex items-start gap-2 rounded-lg border border-over/30 bg-over/10 px-3 py-2 text-xs text-over"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> <span>{err}</span></div>}
      {note && <div className="mt-3 flex items-start gap-2 rounded-lg border border-white/10 bg-ink-900 px-3 py-2 text-xs text-slate-400"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-soon" /> <span>{note}</span></div>}

      {hasRoute && groups.map((g) => (
        <div key={g.baseId} className="mt-3 border-t border-white/5 pt-2">
          <div className="flex items-center justify-between gap-3 py-1">
            <span className="truncate text-sm font-semibold text-slate-200">From {g.baseName}</span>
            <span className="shrink-0 text-xs tabular-nums text-slate-400"><span className="font-semibold text-slate-200">{driveTime(g.totalMinutes)}</span> · {g.totalMiles} mi round-trip</span>
          </div>
          <div className="divide-y divide-white/5">
            {g.legs.map((l, i) => (
              <div key={i} className="flex items-center justify-between gap-3 py-1.5 pl-2 text-sm">
                <div className="flex min-w-0 items-center gap-2 text-slate-400">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: JEEP_LINE_COLOR }} />
                  <span className="truncate">{l.from} <span className="text-slate-600">→</span> {l.to}</span>
                </div>
                <div className="shrink-0 text-right tabular-nums text-slate-500">{driveTime(l.minutes)} · {l.miles} mi</div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function RouteControls({ tripId, data, editable }: { tripId: string; data: TripData; editable: boolean }) {
  const rvStops = !!(data.routeGeometry?.length) || routedStops(data.stops).length > 1;
  const jeepStops = (data.routeJeepGroups?.length || 0) > 0 || jeepBases(data.stops).length > 0;

  return (
    <div className="space-y-3">
      <RvRouteCard tripId={tripId} info={data.routeInfo} legs={data.routeLegs || []} hasStops={rvStops} editable={editable} />
      <JeepRouteCard tripId={tripId} info={data.routeInfoJeep} groups={data.routeJeepGroups || []} hasStops={jeepStops} editable={editable} />
    </div>
  );
}
