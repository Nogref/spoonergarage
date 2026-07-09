import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getFleet } from '@/lib/vehicle-data';
import { VehicleCard } from '@/components/vehicle-card';
import { STATE_META } from '@/components/ui';
import { AlertTriangle, CheckCircle2, Plus } from 'lucide-react';
import { getCurrentUser, canSeeFleet, canSeeTrips } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function Dashboard() {
  const user = await getCurrentUser();
  if (!canSeeFleet(user)) {
    if (canSeeTrips(user)) redirect('/trips');
    return <p className="text-slate-400">You don’t have access to any section yet. Ask an admin to grant you access.</p>;
  }
  const fleet = await getFleet();
  const attention = fleet.filter((v) => v.state === 'overdue' || v.state === 'soon');
  const overdue = attention.filter((v) => v.state === 'overdue').length;

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">The Fleet</h1>
          <p className="text-sm text-slate-400">
            {fleet.length} vehicles · {overdue > 0 ? `${overdue} need attention now` : 'everything on track'}
          </p>
        </div>
        <Link href="/vehicles/new" className="btn-primary">
          <Plus className="h-4 w-4" /> Add vehicle
        </Link>
      </div>

      {/* Needs-attention strip */}
      {attention.length > 0 ? (
        <section className="card p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-300">
            <AlertTriangle className="h-4 w-4 text-soon" /> Needs attention
          </div>
          <div className="flex flex-col divide-y divide-white/5">
            {attention.map((v) => {
              const m = STATE_META[v.state];
              return (
                <Link
                  key={v.id}
                  href={`/vehicles/${v.id}`}
                  className="flex items-center justify-between gap-3 py-2.5 hover:opacity-90"
                >
                  <span className="flex items-center gap-2.5">
                    <span className={`h-2.5 w-2.5 rounded-full ${m.dot}`} />
                    <span className="font-semibold text-slate-100">{v.name}</span>
                  </span>
                  <span className={`text-sm ${m.text}`}>{v.headline}</span>
                </Link>
              );
            })}
          </div>
        </section>
      ) : (
        <section className="card flex items-center gap-3 p-4 text-sm text-slate-300">
          <CheckCircle2 className="h-5 w-5 text-good" />
          Nothing due right now — the whole fleet is caught up.
        </section>
      )}

      {/* Vehicle grid */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {fleet.map((v) => (
          <VehicleCard key={v.id} v={v} />
        ))}
      </section>
    </div>
  );
}
