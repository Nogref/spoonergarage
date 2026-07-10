'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Route, ChevronUp, ChevronDown, X, Plus, Truck, Compass } from 'lucide-react';
import { Modal, useModal } from '@/components/modal';
import { STOP_META, routedStopsFor, type TripStop, type RouteMode } from '@/lib/trip-types';
import { setStopRoute, moveRoutedStop } from '@/app/trips/actions';

const ACCENT: Record<RouteMode, string> = { rv: '#F5A623', jeep: '#22d3ee' };

export function RouteEditor({ tripId, stops }: { tripId: string; stops: TripStop[] }) {
  const m = useModal();
  const router = useRouter();
  const [mode, setMode] = useState<RouteMode>('rv');
  const routed = routedStopsFor(stops, mode);
  const routedIds = new Set(routed.map((s) => s.id));
  const off = stops.filter((s) => !routedIds.has(s.id));

  const refresh = () => router.refresh();

  const tab = (k: RouteMode, label: string, Icon: any) => (
    <button
      onClick={() => setMode(k)}
      className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition ${mode === k ? 'text-ink-950' : 'text-slate-400 hover:text-slate-200'}`}
      style={mode === k ? { background: ACCENT[k] } : undefined}
    >
      <Icon className="h-4 w-4" /> {label}
    </button>
  );

  return (
    <>
      <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => m.setOpen(true)}>
        <Route className="h-3.5 w-3.5" /> Edit route
      </button>
      <Modal open={m.open} onClose={m.onClose} title="Edit driving routes">
        <div className="mb-3 flex gap-1 rounded-xl border border-white/5 bg-ink-850 p-1">
          {tab('rv', 'RV', Truck)}
          {tab('jeep', 'Wrangler', Compass)}
        </div>
        <p className="mb-3 text-xs text-slate-500">
          {mode === 'rv'
            ? 'The line the motorhome drives, base camp to base camp. Reorder with the arrows; leave boondocking and Jeep-only spots off.'
            : 'Day-trip spots for the Wrangler. Each routes as a loop from whichever base camp it’s nested under (set that in the Camps tab), so tag the spots here and group them under a base.'}
        </p>

        <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">On this route ({routed.length})</div>
        <div className="mb-4 space-y-1">
          {routed.map((s, i) => (
            <div key={s.id} className="flex items-center gap-2 rounded-lg border border-white/5 bg-ink-900 px-2.5 py-1.5">
              <span className="w-5 text-center text-xs font-bold" style={{ color: ACCENT[mode] }}>{i + 1}</span>
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: STOP_META[s.type]?.color }} />
              <span className="min-w-0 flex-1 truncate text-sm text-slate-200">{s.name}</span>
              <button onClick={() => moveRoutedStop(tripId, s.id, 'up', mode).then(refresh)} disabled={i === 0} className="text-slate-500 hover:text-slate-200 disabled:opacity-30"><ChevronUp className="h-4 w-4" /></button>
              <button onClick={() => moveRoutedStop(tripId, s.id, 'down', mode).then(refresh)} disabled={i === routed.length - 1} className="text-slate-500 hover:text-slate-200 disabled:opacity-30"><ChevronDown className="h-4 w-4" /></button>
              <button onClick={() => setStopRoute(tripId, s.id, false, mode).then(refresh)} className="text-slate-500 hover:text-over" title="Remove from route"><X className="h-4 w-4" /></button>
            </div>
          ))}
          {routed.length === 0 && <div className="text-sm text-slate-500">No stops on this route yet — add some below.</div>}
        </div>

        {off.length > 0 && (
          <>
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Not on this route</div>
            <div className="max-h-[30vh] space-y-1 overflow-y-auto">
              {off.map((s) => (
                <div key={s.id} className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-white/5">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: STOP_META[s.type]?.color }} />
                  <span className="min-w-0 flex-1 truncate text-sm text-slate-400">{s.name}</span>
                  <button onClick={() => setStopRoute(tripId, s.id, true, mode).then(refresh)} className="btn-ghost !px-2 !py-1 text-xs" title="Add to route"><Plus className="h-3.5 w-3.5" /> route</button>
                </div>
              ))}
            </div>
          </>
        )}
      </Modal>
    </>
  );
}
