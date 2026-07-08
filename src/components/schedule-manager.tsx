'use client';

import { Pencil, Trash2, Plus } from 'lucide-react';
import { Modal, useModal } from './modal';
import { addServiceItem, updateServiceItem, deleteServiceItem } from '@/app/vehicles/[id]/actions';

type Item = { id: string; type: string; intervalMiles: number | null; intervalMonths: number | null; intervalHours: number | null };

export function ScheduleManager({ vehicleId, items }: { vehicleId: string; items: Item[] }) {
  const m = useModal();
  return (
    <>
      <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => m.setOpen(true)}>
        <Pencil className="h-3.5 w-3.5" /> Edit schedule
      </button>
      <Modal open={m.open} onClose={m.onClose} title="Edit maintenance schedule">
        <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
          {items.map((it) => (
            <form
              key={it.id}
              action={updateServiceItem.bind(null, vehicleId, it.id)}
              className="rounded-xl border border-white/5 bg-ink-900 p-3"
            >
              <input name="type" defaultValue={it.type} className="input mb-2" placeholder="Service name" />
              <div className="mb-2 grid grid-cols-3 gap-2">
                <div>
                  <label className="label !mb-1 text-xs">Miles</label>
                  <input name="intervalMiles" inputMode="numeric" defaultValue={it.intervalMiles ?? ''} className="input" placeholder="—" />
                </div>
                <div>
                  <label className="label !mb-1 text-xs">Hours</label>
                  <input name="intervalHours" inputMode="numeric" defaultValue={it.intervalHours ?? ''} className="input" placeholder="—" />
                </div>
                <div>
                  <label className="label !mb-1 text-xs">Months</label>
                  <input name="intervalMonths" inputMode="numeric" defaultValue={it.intervalMonths ?? ''} className="input" placeholder="—" />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button className="btn-primary !px-3 !py-2.5 text-sm">Save</button>
                <button
                  type="button"
                  onClick={() => { if (confirm(`Delete “${it.type}”?`)) deleteServiceItem(vehicleId, it.id); }}
                  className="btn-ghost !px-3 !py-2.5 text-slate-400 hover:text-over"
                  title="Delete"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </form>
          ))}

          {/* Add new */}
          <form action={addServiceItem.bind(null, vehicleId)} className="rounded-xl border border-dashed border-white/10 p-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-amber">
              <Plus className="h-3.5 w-3.5" /> Add a service item
            </div>
            <input name="type" className="input mb-2" placeholder="e.g. Brake fluid, Coolant, Generator oil" required />
            <div className="mb-2 grid grid-cols-3 gap-2">
              <div>
                <label className="label !mb-1 text-xs">Miles</label>
                <input name="intervalMiles" inputMode="numeric" className="input" placeholder="—" />
              </div>
              <div>
                <label className="label !mb-1 text-xs">Hours</label>
                <input name="intervalHours" inputMode="numeric" className="input" placeholder="—" />
              </div>
              <div>
                <label className="label !mb-1 text-xs">Months</label>
                <input name="intervalMonths" inputMode="numeric" className="input" placeholder="—" />
              </div>
            </div>
            <div className="flex justify-end">
              <button className="btn-primary !px-3 !py-2.5 text-sm">Add</button>
            </div>
            <p className="mt-2 text-xs text-slate-500">Fill any of miles, run-hours, or months. Multiple = “whichever comes first”. Hours are for generators.</p>
          </form>
        </div>
      </Modal>
    </>
  );
}
