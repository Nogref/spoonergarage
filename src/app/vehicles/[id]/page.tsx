import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Gauge, Droplet, FileText, Wrench, ParkingCircle, Pencil } from 'lucide-react';
import { getVehicleDetail } from '@/lib/vehicle-data';
import { fmtMiles, fmtDate, fmtMoney, vehicleSubtitle } from '@/lib/utils';
import { StatusPill, STATE_META, ProgressRing } from '@/components/ui';
import { UpdateOdometerButton, LogServiceButton, StorageToggleButton } from '@/components/vehicle-actions';
import { StorageChecklist } from '@/components/storage-checklist';
import { AddDocumentButton, AttachReceiptButton } from '@/components/document-upload';
import { DocumentGrid } from '@/components/document-grid';
import { ScheduleManager } from '@/components/schedule-manager';
import { ComplianceManager } from '@/components/compliance-manager';
import { VehiclePhotoButton } from '@/components/vehicle-photo';
import { RvSystems } from '@/components/rv-systems';
import { RecallCheck } from '@/components/recall-check';
import { FuelCosts } from '@/components/fuel-costs';
import { getVehicleCosts } from '@/lib/costs';
import { getCurrentUser, canEdit as canEditUser, canSeeFleet } from '@/lib/auth';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function VehiclePage({ params }: { params: { id: string } }) {
  const data = await getVehicleDetail(params.id);
  if (!data) notFound();
  const { vehicle, currentMiles, estimated, items, compliance, state, openStorage } = data;
  const stored = vehicle.status === 'in_storage';
  const itemChoices = vehicle.serviceItems.map((i) => ({ id: i.id, type: i.type }));
  const user = await getCurrentUser();
  if (!canSeeFleet(user)) redirect('/trips');
  const editable = canEditUser(user);
  const costs = await getVehicleCosts(vehicle.id);
  const complianceRows = compliance.map((c) => ({
    id: c.record.id,
    type: c.record.type,
    provider: c.record.provider,
    policyNumber: c.record.policyNumber,
    expiresOn: c.record.expiresOn.toISOString().slice(0, 10),
    reminderDays: c.record.reminderDays,
    label: c.label,
    statusLabel: c.status.label,
    state: c.status.state,
  }));

  return (
    <div className="space-y-6">
      <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-200">
        <ArrowLeft className="h-4 w-4" /> Back to fleet
      </Link>

      {/* Header */}
      <section className="card overflow-hidden">
        <div className="relative h-44 bg-gradient-to-br from-ink-800 to-ink-900">
          {vehicle.photoUrl && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={vehicle.photoUrl} alt={vehicle.name} className="absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/10" />
            </>
          )}
          <div className="absolute left-5 top-4"><StatusPill state={state} /></div>
          <div className="absolute right-4 top-4 flex items-center gap-2">
            {editable && <VehiclePhotoButton vehicleId={vehicle.id} hasPhoto={!!vehicle.photoUrl} />}
            {editable && (
              <Link href={`/vehicles/${vehicle.id}/edit`} className="btn-ghost !bg-black/50 !px-2.5 !py-2 backdrop-blur" title="Edit vehicle">
                <Pencil className="h-4 w-4" />
              </Link>
            )}
          </div>
          <div className="absolute bottom-4 left-5 right-5">
            <h1 className="text-2xl font-extrabold text-white">{vehicle.name}</h1>
            <p className="text-sm text-slate-400">
              {vehicleSubtitle(vehicle) || '—'}{vehicle.color ? ` · ${vehicle.color}` : ''}{vehicle.engine ? ` · ${vehicle.engine}` : ''}
            </p>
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
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-300">
            <Wrench className="h-4 w-4 text-amber" /> Maintenance schedule
          </div>
          {editable && (
            <ScheduleManager
              vehicleId={vehicle.id}
              items={vehicle.serviceItems.map((i) => ({ id: i.id, type: i.type, intervalMiles: i.intervalMiles, intervalMonths: i.intervalMonths, intervalHours: i.intervalHours }))}
            />
          )}
        </div>
        <div className="flex flex-col divide-y divide-white/5">
          {items.map(({ item, status, label }) => {
            const prog = status.milesProgress ?? status.hoursProgress ?? status.daysProgress ?? null;
            const every = [
              item.intervalMiles ? `${fmtMiles(item.intervalMiles)} mi` : null,
              item.intervalHours ? `${item.intervalHours} hrs` : null,
              item.intervalMonths ? `${item.intervalMonths} mo` : null,
            ].filter(Boolean).join(' or ');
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
                    {every && <span className="text-slate-600"> · every {every}</span>}
                  </div>
                </div>
              </div>
            );
          })}
          {items.length === 0 && <p className="py-3 text-sm text-slate-500">No service items yet.</p>}
        </div>
      </section>

      {/* RV systems */}
      <RvSystems
        vehicleId={vehicle.id}
        isRv={vehicle.isRv}
        generatorHours={vehicle.generatorHours}
        hasRvItems={vehicle.serviceItems.some((i) => i.category === 'rv' || i.intervalHours)}
        editable={editable}
      />

      {/* Fuel & costs */}
      <FuelCosts vehicleId={vehicle.id} costs={costs} editable={editable} />

      {/* Registration / insurance / inspection */}
      {editable || complianceRows.length > 0 ? (
        <ComplianceManager vehicleId={vehicle.id} rows={complianceRows} />
      ) : null}

      {/* Safety recalls */}
      {(vehicle.make && vehicle.model && vehicle.year) ? <RecallCheck vehicleId={vehicle.id} /> : null}

      {/* History */}
      <section className="card p-5">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-300">
          <Droplet className="h-4 w-4 text-amber" /> Service history
        </div>
        <div className="flex flex-col divide-y divide-white/5">
          {vehicle.serviceLogs.map((log) => (
            <div key={log.id} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="font-semibold text-slate-100">{log.description}</div>
                <div className="text-sm text-slate-500">
                  {fmtDate(log.date)}
                  {log.odometer ? ` · ${fmtMiles(log.odometer)} mi` : ''}
                  {log.vendor ? ` · ${log.vendor}` : ''}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  {log.documents.map((d) => (
                    <a key={d.id} href={`/uploads/${d.storedPath}`} target="_blank" rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-amber hover:underline">
                      <FileText className="h-3.5 w-3.5" /> {d.filename}
                    </a>
                  ))}
                  {editable && <AttachReceiptButton vehicleId={vehicle.id} serviceLogId={log.id} />}
                </div>
              </div>
              <div className="shrink-0 text-sm font-semibold text-slate-300">{fmtMoney(log.cost)}</div>
            </div>
          ))}
          {vehicle.serviceLogs.length === 0 && (
            <p className="py-3 text-sm text-slate-500">No service logged yet. Tap “Log service” after the next oil change.</p>
          )}
        </div>
      </section>

      {/* Documents */}
      <section className="card p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-300">
            <FileText className="h-4 w-4 text-amber" /> Documents
          </div>
          {editable && <AddDocumentButton vehicleId={vehicle.id} />}
        </div>
        <DocumentGrid vehicleId={vehicle.id} docs={vehicle.documents} canEdit={editable} />
      </section>
    </div>
  );
}
