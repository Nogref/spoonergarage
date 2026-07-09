import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { createVehicle } from './actions';
import { VehicleForm } from '@/components/vehicle-form';
import { getCurrentUser, canSeeFleet } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function NewVehicle() {
  const user = await getCurrentUser();
  if (!canSeeFleet(user)) redirect('/trips');
  return (
    <div className="mx-auto max-w-lg space-y-5">
      <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-200">
        <ArrowLeft className="h-4 w-4" /> Back to fleet
      </Link>
      <h1 className="text-2xl font-extrabold text-white">Add a vehicle</h1>
      <VehicleForm action={createVehicle} submitLabel="Create vehicle" showOil />
    </div>
  );
}
