import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Plus, MapPin, Tent } from 'lucide-react';
import { getTrips } from '@/lib/trips';
import { money } from '@/lib/trip-types';
import { getCurrentUser, canEdit, canSeeTrips, canSeeFleet } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const STATUS_STYLE: Record<string, string> = {
  planning: 'bg-amber/15 text-amber',
  active: 'bg-good/15 text-good',
  completed: 'bg-white/10 text-slate-400',
};

export default async function TripsPage() {
  const user = await getCurrentUser();
  if (!canSeeTrips(user)) {
    if (canSeeFleet(user)) redirect('/');
    return <p className="text-slate-400">You don’t have access to any section yet. Ask an admin to grant you access.</p>;
  }
  const trips = await getTrips(user);
  const editable = canEdit(user);
  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">Trips</h1>
          <p className="text-sm text-slate-400">{trips.length} {trips.length === 1 ? 'trip' : 'trips'} planned</p>
        </div>
        {editable && <Link href="/trips/new" className="btn-primary"><Plus className="h-4 w-4" /> New trip</Link>}
      </div>

      {trips.length === 0 ? (
        <section className="card p-8 text-center text-slate-400">No trips yet. Create one to start planning.</section>
      ) : (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {trips.map((t) => (
            <Link key={t.id} href={`/trips/${t.id}`} className="card p-5 transition hover:-translate-y-0.5">
              <div className="mb-2 flex items-center justify-between">
                <span className={`chip ${STATUS_STYLE[t.status] || STATUS_STYLE.completed}`}>{t.status}</span>
                {t.budget > 0 && <span className="text-sm text-slate-400">{money(t.spent)} <span className="text-slate-600">/ {money(t.budget)}</span></span>}
              </div>
              <h2 className="text-lg font-bold text-white">{t.name}</h2>
              {t.subtitle && <p className="text-sm text-slate-400">{t.subtitle}</p>}
              <div className="mt-3 flex flex-wrap gap-4 text-sm text-slate-500">
                {t.startText && <span>{t.startText}</span>}
                {t.durationText && <span>· {t.durationText}</span>}
                <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {t.parks} parks</span>
                <span className="inline-flex items-center gap-1"><Tent className="h-3.5 w-3.5" /> {t.stops} stops</span>
              </div>
            </Link>
          ))}
        </section>
      )}
    </div>
  );
}
