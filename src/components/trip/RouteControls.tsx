'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Route, Loader2, RefreshCw, AlertTriangle, Clock, Milestone } from 'lucide-react';
import { recalcRoute } from '@/app/trips/actions';
import { driveTime, type TripData } from '@/lib/trip-types';

export function RouteControls({ tripId, data, editable }: { tripId: string; data: TripData; editable: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const info = data.routeInfo;
  const legs = data.routeLegs || [];
  const hasRoute = !!info && !!data.routeGeometry?.length;

  async function run() {
    setLoading(true);
    setErr(null);
    try {
      const r = await recalcRoute(tripId);
      if (!r.ok) setErr(r.error);
    } catch {
      setErr('Something went wrong calculating the route.');
    } finally {
      setLoading(false);
      router.refresh();
    }
  }

  // Nothing to show yet and the viewer can't build one.
  if (!hasRoute && !editable) return null;

  return (
    <div className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-300">
            <Route className="h-4 w-4 text-amber" /> Driving route
          </h3>
          {hasRoute ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <span className="inline-flex items-center gap-1.5 font-bold text-slate-100"><Milestone className="h-4 w-4 text-slate-500" />{info!.totalMiles.toLocaleString()} mi</span>
              <span className="inline-flex items-center gap-1.5 font-bold text-slate-100"><Clock className="h-4 w-4 text-slate-500" />{driveTime(info!.totalMinutes)} driving</span>
              <span className="text-xs text-slate-500">{info!.profile} · updated {info!.computedAt}</span>
            </div>
          ) : (
            <p className="mt-1 text-xs text-slate-500">Follow real roads with drive times, sized for the Winnebago. Calculate it once and it’s saved for offline use.</p>
          )}
        </div>
        {editable && (
          <button onClick={run} disabled={loading} className="btn-ghost !px-3 !py-1.5 text-xs disabled:opacity-50">
            {loading ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Routing…</> : hasRoute ? <><RefreshCw className="h-3.5 w-3.5" /> Recalculate</> : <><Route className="h-3.5 w-3.5" /> Calculate route</>}
          </button>
        )}
      </div>

      {info?.stale && hasRoute && (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-soon/30 bg-soon/10 px-3 py-2 text-xs text-soon">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> Stops changed since this route was built — recalculate to update the line and times.
        </div>
      )}

      {err && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-over/30 bg-over/10 px-3 py-2 text-xs text-over">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" /> <span>{err}</span>
        </div>
      )}

      {hasRoute && legs.length > 0 && (
        <div className="mt-3 divide-y divide-white/5 border-t border-white/5">
          {legs.map((l, i) => (
            <div key={i} className="flex items-center justify-between gap-3 py-2 text-sm">
              <div className="min-w-0 flex items-center gap-2 text-slate-300">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded bg-ink-800 text-[11px] font-bold text-amber">{i + 1}</span>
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
