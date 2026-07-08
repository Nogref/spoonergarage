'use client';

import { useRouter } from 'next/navigation';
import { Fuel, DollarSign, Gauge, Plus, Trash2 } from 'lucide-react';
import { Modal, useModal } from './modal';
import { addFuelLog, deleteFuelLog } from '@/app/vehicles/[id]/actions';
import type { VehicleCosts } from '@/lib/costs';

const todayStr = () => new Date().toISOString().slice(0, 10);
const fmt$ = (n: number | null) => (n == null ? '—' : n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }));
const fmtDate = (d: Date | string) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' });

export function FuelCosts({ vehicleId, costs, editable }: { vehicleId: string; costs: VehicleCosts; editable: boolean }) {
  const router = useRouter();
  const m = useModal();

  const stats: { label: string; value: string; Icon: any }[] = [
    { label: 'Avg MPG', value: costs.avgMpg != null ? String(costs.avgMpg) : '—', Icon: Gauge },
    { label: 'Lifetime spend', value: fmt$(costs.lifetimeSpend), Icon: DollarSign },
    { label: 'This year', value: fmt$(costs.yearSpend), Icon: DollarSign },
    { label: 'Cost / mile', value: costs.costPerMile != null ? `$${costs.costPerMile.toFixed(2)}` : '—', Icon: Gauge },
  ];

  return (
    <section className="card p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-300">
          <Fuel className="h-4 w-4 text-amber" /> Fuel &amp; costs
        </div>
        {editable && <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => m.setOpen(true)}><Plus className="h-3.5 w-3.5" /> Add fill-up</button>}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-white/5 bg-ink-900 p-3">
            <div className="text-lg font-extrabold text-slate-100">{s.value}</div>
            <div className="text-xs text-slate-500">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="mt-3 text-xs text-slate-500">
        {costs.fuelSpend > 0 || costs.serviceSpend > 0 ? (
          <>Fuel {fmt$(costs.fuelSpend)} · Service {fmt$(costs.serviceSpend)}{costs.bestMpg ? ` · best ${costs.bestMpg} mpg` : ''}{costs.milesTracked ? ` · ${costs.milesTracked.toLocaleString()} mi tracked` : ''}</>
        ) : (
          'Log fill-ups and service costs to see MPG and spending here.'
        )}
      </div>

      {costs.fills.length > 0 && (
        <div className="mt-4">
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Recent fill-ups</div>
          <div className="divide-y divide-white/5">
            {costs.fills.slice(0, 8).map((f) => (
              <div key={f.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <div className="text-slate-300">
                  {fmtDate(f.date)}
                  <span className="text-slate-500"> · {f.gallons} gal{f.odometer ? ` · ${f.odometer.toLocaleString()} mi` : ''}{f.ppg ? ` · $${f.ppg.toFixed(2)}/gal` : ''}</span>
                </div>
                <div className="flex items-center gap-3">
                  {f.mpg != null && <span className="chip bg-good/10 text-good">{f.mpg} mpg</span>}
                  <span className="tabular-nums font-semibold text-slate-200">{fmt$(f.totalCost)}</span>
                  {editable && <button onClick={() => deleteFuelLog(vehicleId, f.id).then(() => router.refresh())} className="text-slate-500 hover:text-over"><Trash2 className="h-3.5 w-3.5" /></button>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {editable && (
        <Modal open={m.open} onClose={m.onClose} title="Add a fill-up">
          <form action={addFuelLog.bind(null, vehicleId)} onSubmit={() => setTimeout(m.onClose, 50)} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Date</label><input type="date" name="date" defaultValue={todayStr()} className="input" /></div>
              <div><label className="label">Odometer</label><input name="odometer" inputMode="numeric" className="input" placeholder="miles" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Gallons</label><input name="gallons" inputMode="decimal" className="input" placeholder="e.g. 62.4" required /></div>
              <div><label className="label">Total cost</label><input name="totalCost" inputMode="decimal" className="input" placeholder="$" /></div>
            </div>
            <p className="text-xs text-slate-500">Enter the odometer at each fill-up (filled to full) and MPG is calculated automatically.</p>
            <button className="btn-primary btn-lg w-full">Save fill-up</button>
          </form>
        </Modal>
      )}
    </section>
  );
}
