import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { createTrip } from '../actions';
import { getCurrentUser, canSeeTrips, canEdit } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function NewTrip() {
  const user = await getCurrentUser();
  if (!canSeeTrips(user) || !canEdit(user)) redirect('/trips');
  return (
    <div className="mx-auto max-w-lg space-y-5">
      <Link href="/trips" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-200"><ArrowLeft className="h-4 w-4" /> Back to trips</Link>
      <h1 className="text-2xl font-extrabold text-white">New trip</h1>
      <form action={createTrip} className="card space-y-3 p-5">
        <div><label className="label">Trip name</label><input name="name" required className="input" placeholder="e.g. Pacific Northwest Loop" /></div>
        <div><label className="label">Subtitle</label><input name="subtitle" className="input" placeholder="short description" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Start</label><input name="startText" className="input" placeholder="~June 2027" /></div>
          <div><label className="label">Duration</label><input name="durationText" className="input" placeholder="~3 weeks" /></div>
        </div>
        <label className="flex items-center gap-2.5 rounded-xl border border-white/5 bg-ink-900 p-3 text-sm text-slate-200">
          <input type="checkbox" name="copy" value="yes" className="h-4 w-4 accent-amber" />
          Start from a copy of the CO/UT/AZ trip (routes, camps, packing & reference as a template)
        </label>
        <button className="btn-primary btn-lg w-full">Create trip</button>
      </form>
    </div>
  );
}
