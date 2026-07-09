'use client';

import { Trash2 } from 'lucide-react';
import { deleteVehicle } from '@/app/vehicles/[id]/actions';

export function DeleteVehicleButton({ vehicleId, name }: { vehicleId: string; name: string }) {
  return (
    <button
      onClick={() => { if (confirm(`Delete "${name}"? This removes its history, documents, and photos. This cannot be undone.`)) deleteVehicle(vehicleId); }}
      className="w-full rounded-xl border border-over/30 px-4 py-3 text-sm font-semibold text-over hover:bg-over/10"
    >
      <span className="inline-flex items-center gap-2"><Trash2 className="h-4 w-4" /> Delete this vehicle</span>
    </button>
  );
}
