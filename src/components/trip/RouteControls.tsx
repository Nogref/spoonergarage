'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Route, Loader2, RefreshCw, AlertTriangle, Clock, Milestone, Truck, Compass } from 'lucide-react';
import { recalcRoute } from '@/app/trips/actions';
import { driveTime, routedStops, routedStopsJeep, type TripData, type RouteMode, type RouteInfo, type RouteLeg } from '@/lib/trip-types';

const ACCENT: Record<RouteMode, string> = { rv: '#F5A623', jeep: '#22d3ee' };

function RouteCard({
  tripId, mode, title, Icon, info, legs, hasStops, editable,
}: {
  tripId: string; mode: RouteMode; title: string; Icon: any;
  info?: RouteInfo; legs: RouteLeg[]; hasStops: boolean; editable: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const hasRoute = !!info;

  async function run() {
    setLoading(true);
    setErr(null);
    setNote(null);
    try {
      const r = await recalcRoute(tripId, mode);
      if (!r.ok) setErr(r.error);
      else if (r.skipped.length) setNote(`Skipped ${r.skipped.length} off-grid ${r.skipped.length === 1 ? 'spot' : 'spots'} with no nearby road: ${r.skipped.join(', ')}. ${r.legs} legs routed.`);
    } catch {
      setErr('Something went wrong calculating the route.');
    } finally {
      setLoading(false);
      router.refresh();
    }
  }

  // Nothing to show and no way to build it → hide the card entirely.
  if (!hasRoute && !hasStops && !editable) return null;

  return (
    <div className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-300">
            <span className="h-2.5 w-4 rounded-full" style={{ background: ACCENT[mode] }} />
            <Icon className="h-4 w-4 text-slate-400" /> {title}
          </h3>
          {hasRoute ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <span className="inline-flex items-center gap-1.5 font-bold text-slate-100"><Milestone className="h-4 w-4 text-slate-500" />{info!.totalMiles.toLocaleString()} mi</span>
              <span className="inline-flex items-center gap-1.5 font-bold text-slate-100"><Clock className="h-4 w-4 text-slate-500" />{driveTime(info!.totalMinutes)} driving</span>
              <span className="text-xs text-slate-500">{info!.profile} · updated {info!.computedAt}</span>
            </div>
          ) : (
            <p className="mt-1 text-xs text-slate-500">
              {mode === 'rv'
                ? 'Base-camp to base-camp along real roads, sized for the Winnebago.'
                : 'Day-trip driving in the Wrangler — regular car routing.'} {hasStops ? 'Calculate it once and it’s saved for offline.' : 'Add stops to this route first (Edit route or the Camps tab).'}
            </p>
          )}
        </div>
        {editable && (
          <button onClick={run} disabled={loading || (!hasRoute && !hasStops)} className="btn-ghost !px-3 !py-1.5 text-xs disabled:opacity-40">
            {loading ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Routing…</> : hasRoute ? <><RefreshCw className="h-3.5 w-3.5" /> Recalculate</> : <><Route className="h-3.5 w-3.5" /> Calculate</>}
          </button>
        )}
      </div>

      {info?.stale && hasRoute && (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-soon/30 bg-soon/10 px-3 py-2 text-xs text-soon">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> Stops changed since this was built — recalculate to update it.
        </div>
      )}

      {err && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-over/30 bg-over/10 px-3 py-2 text-xs text-over">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> <span>{err}</span>
        </div>
      )}

      {note && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-white/10 bg-ink-900 px-3 py-2 text-xs text-slate-400">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-soon" /> <span>{note}</span>
        </div>
      )}

      {hasRoute && legs.length > 0 && (
        <div className="mt-3 divide-y divide-white/5 border-t border-white/5">
          {legs.map((l, i) => (
            <div key={i} className="flex items-center justify-between gap-3 py-2 text-sm">
              <div className="flex min-w-0 items-center gap-2 text-slate-300">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded bg-ink-800 text-[11px] font-bold" style={{ color: ACCENT[mode] }}>{i + 1}</span>
                <span className="truncate">{l.from} <span className="text-slate-600">→</span> {l.to}</span>
              </div>
              <div className="shrink-0 text-right tabular-nums text-slate-400">
                <span className="font-semibold text-slate-200">{driveTime(l.minutes)}</span> · {l.miles} mi
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function RouteControls({ tripId, data, editable }: { tripId: string; data: TripData; editable: boolean }) {
  const rvStops = !!(data.routeGeometry?.length) || routedStops(data.stops).length > 1;
  const jeepStops = !!(data.routeGeometryJeep?.length) || routedStopsJeep(data.stops).length > 1;

  return (
    <div className="space-y-3">
      <RouteCard tripId={tripId} mode="rv" title="RV route" Icon={Truck} info={data.routeInfo} legs={data.routeLegs || []} hasStops={rvStops} editable={editable} />
      <RouteCard tripId={tripId} mode="jeep" title="Wrangler route" Icon={Compass} info={data.routeInfoJeep} legs={data.routeLegsJeep || []} hasStops={jeepStops} editable={editable} />
    </div>
  );
}
