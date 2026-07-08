'use client';

import { Gauge, Wrench, ParkingCircle, Play } from 'lucide-react';
import { Modal, useModal } from './modal';
import { updateOdometer, logService, setStorage } from '@/app/vehicles/[id]/actions';

const todayStr = () => new Date().toISOString().slice(0, 10);

export function UpdateOdometerButton({ vehicleId, current }: { vehicleId: string; current: number | null }) {
  const m = useModal();
  return (
    <>
      <button className="btn-ghost btn-lg" onClick={() => m.setOpen(true)}>
        <Gauge className="h-5 w-5" /> Update odometer
      </button>
      <Modal open={m.open} onClose={m.onClose} title="Update odometer">
        <form action={updateOdometer.bind(null, vehicleId)} onSubmit={() => setTimeout(m.onClose, 50)}>
          <label className="label">Current mileage</label>
          <input
            name="miles"
            inputMode="numeric"
            autoFocus
            defaultValue={current ?? ''}
            placeholder="e.g. 98,850"
            className="input text-2xl font-bold"
          />
          <p className="mt-2 text-xs text-slate-500">Read it straight off the dash. Estimates fill in the gaps until the next update.</p>
          <button className="btn-primary btn-lg mt-4 w-full">Save mileage</button>
        </form>
      </Modal>
    </>
  );
}

export function LogServiceButton({
  vehicleId,
  current,
  items,
  variant = 'primary',
}: {
  vehicleId: string;
  current: number | null;
  items: { id: string; type: string }[];
  variant?: 'primary' | 'ghost';
}) {
  const m = useModal();
  return (
    <>
      <button className={(variant === 'primary' ? 'btn-primary' : 'btn-ghost') + ' btn-lg'} onClick={() => m.setOpen(true)}>
        <Wrench className="h-5 w-5" /> Log service
      </button>
      <Modal open={m.open} onClose={m.onClose} title="Log a service">
        <form action={logService.bind(null, vehicleId)} onSubmit={() => setTimeout(m.onClose, 50)} className="space-y-3">
          <div>
            <label className="label">What was done</label>
            <select name="serviceItemId" className="input" defaultValue="">
              <option value="">— One-off repair / other —</option>
              {items.map((it) => (
                <option key={it.id} value={it.id}>{it.type}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Notes / description</label>
            <input name="description" className="input" placeholder="e.g. Oil & filter, Mobil 1" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Date</label>
              <input type="date" name="date" defaultValue={todayStr()} className="input" />
            </div>
            <div>
              <label className="label">Odometer</label>
              <input name="odometer" inputMode="numeric" defaultValue={current ?? ''} className="input" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Cost</label>
              <input name="cost" inputMode="decimal" placeholder="$" className="input" />
            </div>
            <div>
              <label className="label">Shop / vendor</label>
              <input name="vendor" className="input" placeholder="optional" />
            </div>
          </div>
          <button className="btn-primary btn-lg mt-1 w-full">Save service</button>
        </form>
      </Modal>
    </>
  );
}

export function StorageToggleButton({ vehicleId, stored }: { vehicleId: string; stored: boolean }) {
  return (
    <button className="btn-ghost btn-lg" onClick={() => setStorage(vehicleId, !stored)}>
      {stored ? <><Play className="h-5 w-5" /> Take out of storage</> : <><ParkingCircle className="h-5 w-5" /> Put in storage</>}
    </button>
  );
}
