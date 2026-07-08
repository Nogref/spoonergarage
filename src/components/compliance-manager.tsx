'use client';

import { useState } from 'react';
import { ShieldCheck, Plus, Pencil, Trash2 } from 'lucide-react';
import { Modal } from './modal';
import { StatusPill } from './ui';
import type { DueState } from '@/lib/due';
import { saveCompliance, deleteCompliance } from '@/app/vehicles/[id]/actions';

export type ComplianceRow = {
  id: string;
  type: string;
  provider: string | null;
  policyNumber: string | null;
  expiresOn: string; // yyyy-mm-dd
  reminderDays: number;
  label: string;
  statusLabel: string;
  state: DueState;
};

const TYPES = [
  { value: 'registration', label: 'Registration' },
  { value: 'insurance', label: 'Insurance' },
  { value: 'inspection', label: 'Inspection' },
];

export function ComplianceManager({ vehicleId, rows }: { vehicleId: string; rows: ComplianceRow[] }) {
  const [editing, setEditing] = useState<ComplianceRow | null>(null);
  const [adding, setAdding] = useState(false);
  const open = adding || !!editing;

  const current = editing;
  const action = saveCompliance.bind(null, vehicleId, current?.id ?? null);

  function close() {
    setAdding(false);
    setEditing(null);
  }

  return (
    <section className="card p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-300">
          <ShieldCheck className="h-4 w-4 text-amber" /> Registration, insurance &amp; inspection
        </div>
        <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => setAdding(true)}>
          <Plus className="h-3.5 w-3.5" /> Add
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-slate-500">
          Nothing tracked yet. Add registration, insurance, or an inspection with its expiry date and you’ll get reminders before it lapses.
        </p>
      ) : (
        <div className="flex flex-col divide-y divide-white/5">
          {rows.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-100">{r.label}</span>
                  <StatusPill state={r.state} />
                </div>
                <div className="text-sm text-slate-500">
                  Expires {new Date(r.expiresOn + 'T00:00:00').toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })} · {r.statusLabel}
                  {r.provider ? ` · ${r.provider}` : ''}
                  {r.policyNumber ? ` · #${r.policyNumber}` : ''}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button onClick={() => setEditing(r)} className="btn-ghost !px-2.5 !py-2" title="Edit"><Pencil className="h-4 w-4" /></button>
                <button
                  onClick={() => { if (confirm(`Delete ${r.label}?`)) deleteCompliance(vehicleId, r.id); }}
                  className="btn-ghost !px-2.5 !py-2 text-slate-400 hover:text-over" title="Delete"
                ><Trash2 className="h-4 w-4" /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={close} title={current ? `Edit ${current.label}` : 'Add coverage / expiry'}>
        <form action={action} onSubmit={() => setTimeout(close, 50)} className="space-y-3">
          <div>
            <label className="label">Type</label>
            <select name="type" defaultValue={current?.type ?? 'registration'} className="input">
              {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Expires on</label>
            <input type="date" name="expiresOn" defaultValue={current?.expiresOn ?? ''} className="input" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Provider</label><input name="provider" defaultValue={current?.provider ?? ''} className="input" placeholder="optional" /></div>
            <div><label className="label">Policy / plate #</label><input name="policyNumber" defaultValue={current?.policyNumber ?? ''} className="input" placeholder="optional" /></div>
          </div>
          <div>
            <label className="label">Remind me this many days before</label>
            <input name="reminderDays" inputMode="numeric" defaultValue={current?.reminderDays ?? 30} className="input" />
          </div>
          <button className="btn-primary btn-lg w-full">{current ? 'Save' : 'Add'}</button>
        </form>
      </Modal>
    </section>
  );
}
