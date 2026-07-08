import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Gauge, Droplet, FileText, Wrench, ParkingCircle } from 'lucide-react';
import { getVehicleDetail } from '@/lib/vehicle-data';
import { fmtMiles, fmtDate, fmtMoney, vehicleSubtitle } from '@/lib/utils';
import { StatusPill, STATE_META, ProgressRing } from '@/components/ui';
import { UpdateOdometerButton, LogServiceButton, StorageToggleButton } from '@/components/vehicle-actions';
import { StorageChecklist } from '@/components/storage-checklist';

export const dynamic = 'force-dynamic';

export default async function VehiclePage({ params }: { params: { id: string } }) {
  const data = await getVehicleDetail(params.id);
  if (!data) notFound();
  const { vehicle, currentMiles, estimated, items, state, openStorage } = data;
  const stored = vehicle.status === 'in_storage';
  const itemChoices = vehicle.serviceItems.map((i) => ({ id: i.id, type: i.type }));

  return (
    <div className="space-y-6">
      <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-200">
        <ArrowLeft className="h-4 w-4" /> Back to fleet
      </Link>

      {/* Header */}
      <section className="card overflow-hidden">
        <div className="relative h-36 bg-gradient-to-br from-ink-800 to-ink-900">
          <div className="absolute left-5 top-4"><StatusPill state={state} /></div>
          <div className="absolute bottom-4 left-5 right-5">
            <h1 className="text-2xl font-extrabold text-white">{vehicle.name}</h1>
            <p className="text-sm text-slate-400">{vehicleSubtitle(vehicle) || '—'}{vehicle.color ? ` · ${vehicle.color}` : ''}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 p-5">
          <div className="flex items-center gap-2 text-lg">
            <Gauge className="h-5 w-5 text-slate-500" />
            <span className="font-bold text-slate-100">{fmtMiles(currentMiles)}</span>
            <span className="text-sm text-slate-500">mi{estimated ? ' · estimated' : ''}</span>
          </div>
          <div className="flex flex-1 flex-wrap justify-end gap-2">
            <UpdateOdometerButton vehicleId={vehicle.id} current={currentMiles} />
            <LogServiceButton vehicleId={vehicle.id} current={currentMiles} items={itemChoices} />
            <StorageToggleButton vehicleId={vehicle.id} stored={stored} />
          </div>
        </div>
      </section>

      {/* Storage checklist */}
      {stored && openStorage && (
        <section className="card p-5">
          <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-stored">
            <ParkingCircle className="h-4 w-4" /> In storage since {fmtDate(openStorage.startDate)}
          </div>
          <p className="mb-4 text-xs text-slate-500">Mileage reminders are paused. Date-based safety items still apply.</p>
          <StorageChecklist vehicleId={vehicle.id} storageId={openStorage.id} which="prep"
            title="Storage prep" items={JSON.parse(openStorage.prepChecklist || '[]')} />
          <div className="h-4" />
          <StorageChecklist vehicleId={vehicle.id} storageId={openStorage.id} which="wake"
            title="Wake-up checklist" items={JSON.parse(openStorage.wakeChecklist || '[]')} />
        </section>
      )}

      {/* Maintenance schedule */}
      <section className="card p-5">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-300">
          <Wrench className="h-4 w-4 text-amber" /> Maintenance schedule
        </div>
        <div className="flex flex-col divide-y divide-white/5">
          {items.map(({ item, status, label }) => {
            const prog = status.milesProgress ?? status.daysProgress ?? null;
            return (
              <div key={item.id} className="flex items-center gap-4 py-3">
                <ProgressRing value={prog} state={status.state} size={52} stroke={5}
                  label={prog !== null ? `${Math.round(prog * 100)}%` : '—'} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-100">{item.type}</span>
                    <StatusPill state={status.state} />
                  </div>
                  <div className="mt-0.5 text-sm text-slate-400">
                    {label}
                    <span className="text-slate-600"> · every {item.intervalMiles ? `${fmtMiles(item.intervalMiles)} mi` : ''}
                    {item.intervalMiles && item.intervalMonths ? ' or ' : ''}
                    {item.intervalMonths ? `${item.intervalMonths} mo` : ''}</span>
                  </div>
                </div>
              </div>
            );
          })}
          {items.length === 0 && <p className="py-3 text-sm text-slate-500">No service items yet.</p>}
        </div>
      </section>

      {/* History */}
      <section className="card p-5">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-300">
          <Droplet className="h-4 w-4 text-amber" /> Service history
        </div>
        <div className="flex flex-col divide-y divide-white/5">
          {vehicle.serviceLogs.map((log) => (
            <div key={log.id} className="flex items-start justify-between gap-3 py-3">
              <div>
                <div className="font-semibold text-slate-100">{log.description}</div>
                <div className="text-sm text-slate-500">
                  {fmtDate(log.date)}
                  {log.odometer ? ` · ${fmtMiles(log.odometer)} mi` : ''}
                  {log.vendor ? ` · ${log.vendor}` : ''}
                  {log.documents.length ? ` · ${log.documents.length} doc${log.documents.length > 1 ? 's' : ''}` : ''}
                </div>
              </div>
              <div className="text-sm font-semibold text-slate-300">{fmtMoney(log.cost)}</div>
            </div>
          ))}
          {vehicle.serviceLogs.length === 0 && (
            <p className="py-3 text-sm text-slate-500">No service logged yet. Tap “Log service” after the next oil change.</p>
          )}
        </div>
      </section>

      {/* Documents */}
      <section className="card p-5">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-300">
          <FileText className="h-4 w-4 text-amber" /> Documents
        </div>
        {vehicle.documents.length === 0 ? (
          <p className="text-sm text-slate-500">
            No documents yet. Receipts you attach when logging a service will appear here, organized by type.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {vehicle.documents.map((d) => (
              <a key={d.id} href={`/uploads/${d.storedPath}`} target="_blank" className="btn-ghost justify-start !py-3">
                <FileText className="h-4 w-4 shrink-0" />
                <span className="truncate">{d.filename}</span>
              </a>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
