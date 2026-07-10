'use client';

import { useRouter } from 'next/navigation';
import { Route, ChevronUp, ChevronDown, X, Plus } from 'lucide-react';
import { Modal, useModal } from '@/components/modal';
import { STOP_META, routedStops, type TripStop } from '@/lib/trip-types';
import { setStopRoute, moveRoutedStop } from '@/app/trips/actions';

export function RouteEditor({ tripId, stops }: { tripId: string; stops: TripStop[] }) {
  const m = useModal();
  const router = useRouter();
  const routed = routedStops(stops);
  const routedIds = new Set(routed.map((s) => s.id));
  const off = stops.filter((s) => !routedIds.has(s.id));

  const refresh = () => router.refresh();

  return (
    <>
      <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => m.setOpen(true)}>
        <Route className="h-3.5 w-3.5" /> Edit route
      </button>
      <Modal open={m.open} onClose={m.onClose} title="Edit driving route">
        <p className="mb-3 text-xs text-slate-500">
          The amber line follows these stops in order. Reorder them with the arrows, and toggle any stop on or off the route. Boondocking and Jeep-only spots are usually left off.
        </p>

        <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">On the route ({routed.length})</div>
        <div className="mb-4 space-y-1">
          {routed.map((s, i) => (
            <div key={s.id} className="flex items-center gap-2 rounded-lg border border-white/5 bg-ink-900 px-2.5 py-1.5">
              <span className="w-5 text-center text-xs font-bold text-amber">{i + 1}</span>
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: STOP_META[s.type]?.color }} />
              <span className="min-w-0 flex-1 truncate text-sm text-slate-200">{s.name}</span>
              <button onClick={() => moveRoutedStop(tripId, s.id, 'up').then(refresh)} disabled={i === 0} className="text-slate-500 hover:text-slate-200 disabled:opacity-30"><ChevronUp className="h-4 w-4" /></button>
              <button onClick={() => moveRoutedStop(tripId, s.id, 'down').then(refresh)} disabled={i === routed.length - 1} className="text-slate-500 hover:text-slate-200 disabled:opacity-30"><ChevronDown className="h-4 w-4" /></button>
              <button onClick={() => setStopRoute(tripId, s.id, false).then(refresh)} className="text-slate-500 hover:text-over" title="Remove from route"><X className="h-4 w-4" /></button>
            </div>
          ))}
          {routed.length === 0 && <div className="text-sm text-slate-500">No stops on the route yet — add some below.</div>}
        </div>

        {off.length > 0 && (
          <>
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Not on the route</div>
            <div className="max-h-[30vh] space-y-1 overflow-y-auto">
              {off.map((s) => (
                <div key={s.id} className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-white/5">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: STOP_META[s.type]?.color }} />
                  <span className="min-w-0 flex-1 truncate text-sm text-slate-400">{s.name}</span>
                  <button onClick={() => setStopRoute(tripId, s.id, true).then(refresh)} className="btn-ghost !px-2 !py-1 text-xs" title="Add to route"><Plus className="h-3.5 w-3.5" /> route</button>
                </div>
              ))}
            </div>
          </>
        )}
      </Modal>
    </>
  );
}
