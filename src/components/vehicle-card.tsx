import Link from 'next/link';
import { Car, Gauge, Droplet } from 'lucide-react';
import { cn } from '@/lib/utils';
import { fmtMiles, vehicleSubtitle } from '@/lib/utils';
import { StatusPill, STATE_META, ProgressRing } from './ui';
import type { FleetVehicle } from '@/lib/vehicle-data';
import { withBase } from '@/lib/base-path';

export function VehicleCard({ v }: { v: FleetVehicle }) {
  const m = STATE_META[v.state];
  const oilProgress = v.oil?.status.milesProgress ?? v.oil?.status.daysProgress ?? null;
  const oilRingState = v.oil?.status.state ?? 'good';

  return (
    <Link
      href={`/vehicles/${v.id}`}
      className={cn(
        'card group relative flex flex-col overflow-hidden p-0 transition hover:-translate-y-0.5',
        v.state === 'overdue' && 'ring-1 ring-over/40',
      )}
    >
      {/* Photo / glyph header */}
      <div className="relative h-32 w-full overflow-hidden bg-gradient-to-br from-ink-800 to-ink-900">
        {v.photoUrl ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={withBase(v.photoUrl)} alt={v.name} className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
          </>
        ) : (
          <>
            <div
              className="absolute inset-0 opacity-40"
              style={{ background: `radial-gradient(120px 80px at 80% 20%, ${m.ring}22, transparent 70%)` }}
            />
            <Car className="absolute right-4 top-1/2 h-20 w-20 -translate-y-1/2 text-white/10" strokeWidth={1} />
          </>
        )}
        <div className="absolute left-4 top-4">
          <StatusPill state={v.state} />
        </div>
        <div className="absolute bottom-3 left-4 right-4">
          <div className="text-lg font-bold text-white drop-shadow">{v.name}</div>
          <div className="text-xs text-slate-400">{vehicleSubtitle(v) || '—'}</div>
        </div>
      </div>

      {/* Body */}
      <div className="flex items-center gap-4 p-4">
        <ProgressRing
          value={oilProgress}
          state={oilRingState}
          size={62}
          label={v.oil ? `${Math.round((oilProgress ?? 0) * 100)}%` : '—'}
          sublabel="oil"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-sm text-slate-300">
            <Gauge className="h-4 w-4 text-slate-500" />
            <span className="font-semibold text-slate-100">{fmtMiles(v.currentMiles)}</span>
            <span className="text-slate-500">mi{v.estimated ? ' · est.' : ''}</span>
          </div>
          <div className={cn('mt-1 flex items-start gap-1.5 text-sm', STATE_META[v.state === 'stored' ? 'stored' : oilRingState].text)}>
            <Droplet className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="line-clamp-2">{v.headline}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}
