'use client';

import { Caravan, Timer, Plus } from 'lucide-react';
import { Modal, useModal } from './modal';
import { updateGeneratorHours, addRvDefaults } from '@/app/vehicles/[id]/actions';

export function RvSystems({
  vehicleId,
  isRv,
  generatorHours,
  hasRvItems,
  editable,
}: {
  vehicleId: string;
  isRv: boolean;
  generatorHours: number | null;
  hasRvItems: boolean;
  editable: boolean;
}) {
  const m = useModal();

  if (!isRv) {
    if (!editable) return null;
    return (
      <section className="card flex items-center justify-between gap-3 p-5">
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <Caravan className="h-4 w-4 text-amber" /> Is this an RV or motorhome?
        </div>
        <form action={addRvDefaults.bind(null, vehicleId)}>
          <button className="btn-ghost !px-3 !py-1.5 text-xs">
            <Plus className="h-3.5 w-3.5" /> Set up RV systems
          </button>
        </form>
      </section>
    );
  }

  return (
    <section className="card p-5">
      <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-300">
        <Caravan className="h-4 w-4 text-amber" /> RV systems
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Timer className="h-5 w-5 text-slate-500" />
          <span className="text-lg font-bold text-slate-100">{generatorHours?.toLocaleString() ?? '—'}</span>
          <span className="text-sm text-slate-500">generator hours</span>
        </div>
        {editable && (
          <div className="flex gap-2">
            {!hasRvItems && (
              <form action={addRvDefaults.bind(null, vehicleId)}>
                <button className="btn-ghost">
                  <Plus className="h-4 w-4" /> Add RV maintenance defaults
                </button>
              </form>
            )}
            <button className="btn-ghost" onClick={() => m.setOpen(true)}>
              <Timer className="h-4 w-4" /> Update hours
            </button>
          </div>
        )}
      </div>

      <p className="mt-3 text-xs text-slate-500">
        Generator maintenance is tracked by run-hours. Update the hour meter now and then, and log service to reset the clock.
      </p>

      <Modal open={m.open} onClose={m.onClose} title="Update generator hours">
        <form action={updateGeneratorHours.bind(null, vehicleId)} onSubmit={() => setTimeout(m.onClose, 50)}>
          <label className="label">Generator hour meter</label>
          <input name="hours" inputMode="numeric" autoFocus defaultValue={generatorHours ?? ''} className="input text-2xl font-bold" placeholder="e.g. 320" />
          <button className="btn-primary btn-lg mt-4 w-full">Save hours</button>
        </form>
      </Modal>
    </section>
  );
}
