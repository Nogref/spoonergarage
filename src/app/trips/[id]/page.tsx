import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getTrip } from '@/lib/trips';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, canEdit } from '@/lib/auth';
import { TripView } from '@/components/trip/TripView';
import { deleteTrip } from '../actions';

export const dynamic = 'force-dynamic';

const STATUS_STYLE: Record<string, string> = {
  planning: 'bg-amber/15 text-amber',
  active: 'bg-good/15 text-good',
  completed: 'bg-white/10 text-slate-400',
};

export default async function TripDetail({ params }: { params: { id: string } }) {
  const t = await getTrip(params.id);
  if (!t) notFound();
  const user = await getCurrentUser();
  const editable = canEdit(user);
  const vehicles = await prisma.vehicle.findMany({ where: { status: { not: 'retired' } }, orderBy: { sortOrder: 'asc' }, select: { id: true, name: true } });

  return (
    <div className="space-y-5">
      <Link href="/trips" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-200"><ArrowLeft className="h-4 w-4" /> Back to trips</Link>
      <div>
        <div className="mb-1"><span className={`chip ${STATUS_STYLE[t.trip.status] || STATUS_STYLE.completed}`}>{t.trip.status}</span></div>
        <h1 className="text-2xl font-extrabold tracking-tight text-white">{t.trip.name}</h1>
        {t.trip.subtitle && <p className="text-sm text-slate-400">{t.trip.subtitle}</p>}
      </div>

      <TripView
        meta={{ id: t.trip.id, name: t.trip.name, subtitle: t.trip.subtitle, status: t.trip.status, startText: t.trip.startText, durationText: t.trip.durationText }}
        data={t.data}
        readiness={t.readiness}
        vehicles={vehicles}
        vehicleIds={t.vehicleIds}
        editable={editable}
        deleteAction={deleteTrip.bind(null, t.trip.id)}
      />
    </div>
  );
}
