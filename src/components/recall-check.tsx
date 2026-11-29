'use client';

import { useState } from 'react';
import { ShieldAlert, Loader2, CheckCircle2, AlertOctagon } from 'lucide-react';
import { withBase } from '@/lib/base-path';

type Recall = {
  campaign: string;
  component: string;
  summary: string;
  consequence: string;
  remedy: string;
  date: string;
  parkIt: boolean;
  parkOutside: boolean;
};

export function RecallCheck({ vehicleId }: { vehicleId: string }) {
  const [state, setState] = useState<'idle' | 'loading' | 'done'>('idle');
  const [recalls, setRecalls] = useState<Recall[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function check() {
    setState('loading');
    setError(null);
    try {
      const res = await fetch(withBase(`/api/vehicles/${vehicleId}/recalls/`));
      const d = await res.json();
      if (d.error) setError(d.error);
      setRecalls(d.recalls || []);
    } catch {
      setError('Could not reach the recall service.');
    }
    setState('done');
  }

  return (
    <section className="card p-5">
      <div className="mb-1 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-300">
          <ShieldAlert className="h-4 w-4 text-amber" /> Safety recalls
        </div>
        <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={check} disabled={state === 'loading'}>
          {state === 'loading' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          {state === 'idle' ? 'Check for recalls' : 'Re-check'}
        </button>
      </div>
      <p className="text-xs text-slate-500">Open safety recalls from NHTSA, by make/model/year.</p>

      {state === 'done' && error && <p className="mt-3 text-sm text-soon">{error}</p>}

      {state === 'done' && !error && recalls.length === 0 && (
        <div className="mt-3 flex items-center gap-2 text-sm text-good">
          <CheckCircle2 className="h-4 w-4" /> No open recalls found. You’re clear.
        </div>
      )}

      {recalls.length > 0 && (
        <div className="mt-3 space-y-3">
          <div className="text-sm font-semibold text-over">{recalls.length} recall{recalls.length > 1 ? 's' : ''} on file</div>
          {recalls.map((r, i) => (
            <div key={i} className="rounded-xl border border-over/20 bg-over/5 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-100">{r.component}</span>
                {r.campaign && <span className="chip bg-white/5 text-slate-400">{r.campaign}</span>}
                {(r.parkIt || r.parkOutside) && (
                  <span className="chip bg-over/15 text-over"><AlertOctagon className="h-3 w-3" /> {r.parkIt ? 'Do not drive' : 'Park outside'}</span>
                )}
              </div>
              <p className="mt-1.5 text-sm text-slate-300">{r.summary}</p>
              {r.remedy && <p className="mt-1.5 text-sm text-slate-500"><span className="font-medium text-slate-400">Remedy:</span> {r.remedy}</p>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
