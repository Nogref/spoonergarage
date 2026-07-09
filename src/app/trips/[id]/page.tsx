import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getTrip } from '@/lib/trips';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, canEdit, canSeeTrips, canSeeFleet } from '@/lib/auth';
import { TripView } from '@/components/trip/TripView';
import { deleteTrip } from '../actions';

export const dynamic = 'force-dynamic';

const STATUS_STYLE: Record<string, string> = {
  planning: 'bg-amber/15 text-amber',
  active: 'bg-good/15 text-good',
  completed: 'bg-white/10 text-slate-400',
};

export default async function TripDetail({ params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!canSeeTrips(user)) {
    if (canSeeFleet(user)) redirect('/');
    notFound();
  }
  const t = await getTrip(params.id, user);
  if (!t) notFound();
  const editable = canEdit(user);
  const isAdminUser = user?.role === 'ADMIN';
  const vehicles = await prisma.vehicle.findMany({ where: { status: { not: 'retired' } }, orderBy: { sortOrder: 'asc' }, select: { id: true, name: true } });
  // Only admins manage who can see a trip.
  const people = isAdminUser
    ? (await prisma.user.findMany({ orderBy: { createdAt: 'asc' }, select: { id: true, name: true, role: true } })).filter((u) => u.role !== 'ADMIN')
    : [];

  return (
    <div className="space-y-5">
      <Link href="/trips" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-200"><ArrowLeft className="h-4 w-4" /> Back to trips</Link>
      <div>
        <div className="mb-1"><span className={`chip ${STATUS_STYLE[t.trip.status] || STATUS_STYLE.completed}`}>{t.trip.status}</span></div>
        <h1 className="text-2xl font-extrabold tracking-tight text-white">{t.trip.name}</h1>
        {t.trip.subtitle && <p className="text-sm text-slate-400">{t.trip.subtitle}</p>}
      </div>

      <TripView
        meta={{ id: t.trip.id, name: t.trip.name, subtitle: t.trip.subtitle, status: t.trip.status, startText: t.trip.startText, durationText: t.trip.durationText, restricted: t.trip.restricted }}
        data={t.data}
        readiness={t.readiness}
        vehicles={vehicles}
        vehicleIds={t.vehicleIds}
        editable={editable}
        isAdmin={isAdminUser}
        people={people}
        allowedUserIds={t.allowedUserIds}
        deleteAction={deleteTrip.bind(null, t.trip.id)}
      />
    </div>
  );
}
