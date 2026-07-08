import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { createVehicle } from './actions';

export default function NewVehicle() {
  return (
    <div className="mx-auto max-w-lg space-y-5">
      <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-200">
        <ArrowLeft className="h-4 w-4" /> Back to fleet
      </Link>
      <h1 className="text-2xl font-extrabold text-white">Add a vehicle</h1>
      <form action={createVehicle} className="card space-y-3 p-5">
        <div>
          <label className="label">Name (what your dad calls it)</label>
          <input name="name" required className="input" placeholder="e.g. The Wrangler" />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div><label className="label">Year</label><input name="year" inputMode="numeric" className="input" /></div>
          <div><label className="label">Make</label><input name="make" className="input" /></div>
          <div><label className="label">Model</label><input name="model" className="input" /></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Color</label><input name="color" className="input" /></div>
          <div><label className="label">Avg miles / year</label><input name="avg" inputMode="numeric" defaultValue={6000} className="input" /></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Oil: every (miles)</label><input name="oilMiles" inputMode="numeric" defaultValue={5000} className="input" /></div>
          <div><label className="label">…or (months)</label><input name="oilMonths" inputMode="numeric" defaultValue={12} className="input" /></div>
        </div>
        <button className="btn-primary btn-lg w-full">Create vehicle</button>
      </form>
    </div>
  );
}
