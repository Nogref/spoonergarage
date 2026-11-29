'use client';

import { useState } from 'react';
import { Sparkles, Loader2 } from 'lucide-react';
import { withBase } from '@/lib/base-path';

type Initial = {
  name?: string | null;
  vin?: string | null;
  year?: number | null;
  make?: string | null;
  model?: string | null;
  trim?: string | null;
  color?: string | null;
  engine?: string | null;
  avgMilesPerYear?: number | null;
  isRv?: boolean | null;
  winterizeMonth?: number | null;
  dewinterizeMonth?: number | null;
};

const MONTHS = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function VehicleForm({
  action,
  initial = {},
  submitLabel,
  showOil = false,
}: {
  action: (formData: FormData) => void;
  initial?: Initial;
  submitLabel: string;
  showOil?: boolean;
}) {
  const [v, setV] = useState({
    name: initial.name ?? '',
    vin: initial.vin ?? '',
    year: initial.year?.toString() ?? '',
    make: initial.make ?? '',
    model: initial.model ?? '',
    trim: initial.trim ?? '',
    color: initial.color ?? '',
    engine: initial.engine ?? '',
    avg: (initial.avgMilesPerYear ?? 6000).toString(),
    oilMiles: '5000',
    oilMonths: '12',
    isRv: initial.isRv ?? false,
    winterizeMonth: initial.winterizeMonth?.toString() ?? '',
    dewinterizeMonth: initial.dewinterizeMonth?.toString() ?? '',
  });
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });

  const [decoding, setDecoding] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  async function decode() {
    if (!v.vin.trim()) return;
    setDecoding(true);
    setMsg(null);
    try {
      const res = await fetch(withBase(`/api/decode-vin/?vin=${encodeURIComponent(v.vin.trim())}`));
      const d = await res.json();
      if (d.error) {
        setMsg({ kind: 'err', text: d.error });
      } else {
        setV((cur) => ({
          ...cur,
          year: d.year?.toString() ?? cur.year,
          make: d.make ?? cur.make,
          model: d.model ?? cur.model,
          trim: d.trim ?? cur.trim,
          engine: d.engine ?? cur.engine,
          name: cur.name || [d.year, d.make, d.model].filter(Boolean).join(' '),
        }));
        setMsg({ kind: 'ok', text: `Decoded: ${[d.year, d.make, d.model, d.trim].filter(Boolean).join(' ')}` });
      }
    } catch {
      setMsg({ kind: 'err', text: 'Could not reach the VIN service. Enter details manually.' });
    }
    setDecoding(false);
  }

  return (
    <form action={action} className="card space-y-3 p-5">
      {/* VIN + decode */}
      <div>
        <label className="label">VIN <span className="font-normal text-slate-500">(optional — decode to auto-fill)</span></label>
        <div className="flex gap-2">
          <input name="vin" value={v.vin} onChange={set('vin')} className="input font-mono uppercase" placeholder="17-character VIN" maxLength={17} />
          <button type="button" onClick={decode} disabled={decoding || !v.vin.trim()} className="btn-ghost shrink-0">
            {decoding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Decode
          </button>
        </div>
        {msg && <p className={`mt-2 text-sm ${msg.kind === 'ok' ? 'text-good' : 'text-soon'}`}>{msg.text}</p>}
      </div>

      <div>
        <label className="label">Name</label>
        <input name="name" required value={v.name} onChange={set('name')} className="input" placeholder="e.g. The Wrangler" />
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div><label className="label">Year</label><input name="year" inputMode="numeric" value={v.year} onChange={set('year')} className="input" /></div>
        <div><label className="label">Make</label><input name="make" value={v.make} onChange={set('make')} className="input" /></div>
        <div><label className="label">Model</label><input name="model" value={v.model} onChange={set('model')} className="input" /></div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div><label className="label">Trim</label><input name="trim" value={v.trim} onChange={set('trim')} className="input" /></div>
        <div><label className="label">Color</label><input name="color" value={v.color} onChange={set('color')} className="input" /></div>
        <div><label className="label">Engine</label><input name="engine" value={v.engine} onChange={set('engine')} className="input" placeholder="e.g. 6.2L 8-cyl" /></div>
      </div>

      <div className={showOil ? 'grid grid-cols-3 gap-3' : ''}>
        <div><label className="label">Avg miles / year</label><input name="avg" inputMode="numeric" value={v.avg} onChange={set('avg')} className="input" /></div>
        {showOil && (
          <>
            <div><label className="label">Oil: every (miles)</label><input name="oilMiles" inputMode="numeric" value={v.oilMiles} onChange={set('oilMiles')} className="input" /></div>
            <div><label className="label">…or (months)</label><input name="oilMonths" inputMode="numeric" value={v.oilMonths} onChange={set('oilMonths')} className="input" /></div>
          </>
        )}
      </div>

      {/* RV & seasonal */}
      <div className="rounded-xl border border-white/5 bg-ink-900 p-3">
        <label className="flex items-center gap-2.5 text-sm font-medium text-slate-200">
          <input
            type="checkbox"
            name="isRv"
            checked={v.isRv}
            onChange={(e) => setV({ ...v, isRv: e.target.checked })}
            className="h-4 w-4 accent-amber"
          />
          This is an RV / motorhome
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div>
            <label className="label">Winterize by</label>
            <select name="winterizeMonth" value={v.winterizeMonth} onChange={set('winterizeMonth')} className="input">
              {MONTHS.map((mo, i) => <option key={i} value={i === 0 ? '' : i}>{mo || '— none —'}</option>)}
            </select>
          </div>
          <div>
            <label className="label">De-winterize by</label>
            <select name="dewinterizeMonth" value={v.dewinterizeMonth} onChange={set('dewinterizeMonth')} className="input">
              {MONTHS.map((mo, i) => <option key={i} value={i === 0 ? '' : i}>{mo || '— none —'}</option>)}
            </select>
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-500">Set months to get seasonal winterize / de-winterize reminders (great for the RV and the classic).</p>
      </div>

      <button className="btn-primary btn-lg w-full">{submitLabel}</button>
    </form>
  );
}
