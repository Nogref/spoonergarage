import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, canEdit } from '@/lib/auth';
import { updateVehicle } from '../actions';
import { VehicleForm } from '@/components/vehicle-form';
import { DeleteVehicleButton } from '@/components/delete-vehicle';

export const dynamic = 'force-dynamic';

export default async function EditVehicle({ params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!canEdit(user)) return <p className="text-slate-400">You have view-only access.</p>;
  const v = await prisma.vehicle.findUnique({ where: { id: params.id } });
  if (!v) notFound();
  const action = updateVehicle.bind(null, v.id);
  return (
    <div className="mx-auto max-w-lg space-y-5">
      <Link href={`/vehicles/${v.id}`} className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-200">
        <ArrowLeft className="h-4 w-4" /> Back to vehicle
      </Link>
      <h1 className="text-2xl font-extrabold text-white">Edit {v.name}</h1>
      <VehicleForm action={action} submitLabel="Save changes" initial={v} />
      {canEdit(user) && (
        <div className="card p-5">
          <div className="mb-2 text-sm font-semibold text-slate-300">Danger zone</div>
          <DeleteVehicleButton vehicleId={v.id} name={v.name} />
        </div>
      )}
    </div>
  );
}
