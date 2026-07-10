'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import {
  Map as MapIcon, CalendarDays, DollarSign, Receipt, CheckSquare, Tent, BookOpen,
  Gauge, Plus, Trash2, Pencil, RotateCcw, ChevronDown, ChevronUp, Truck, Star, ExternalLink, Route, Compass,
} from 'lucide-react';
import { Modal, useModal } from '@/components/modal';
import { ImportTripButton } from './ImportTrip';
import { RouteEditor } from './RouteEditor';
import { RouteControls } from './RouteControls';
import { STATE_META } from '@/components/ui';
import { money, STOP_META, routedStops, routedStopsJeep, type TripData, type TripStop } from '@/lib/trip-types';
import type { VehicleReadiness } from '@/lib/trips';
import * as A from '@/app/trips/actions';

const TripMap = dynamic(() => import('./TripMap'), { ssr: false, loading: () => <div className="h-[70vh] rounded-2xl bg-ink-850" /> });

type Meta = { id: string; name: string; subtitle: string | null; status: string; startText: string | null; durationText: string | null; restricted?: boolean };
type Vehicle = { id: string; name: string };
type Person = { id: string; name: string; role: string };

const TABS = [
  { k: 'overview', label: 'Overview', Icon: Truck },
  { k: 'map', label: 'Map', Icon: MapIcon },
  { k: 'schedule', label: 'Schedule', Icon: CalendarDays },
  { k: 'budget', label: 'Budget', Icon: DollarSign },
  { k: 'expenses', label: 'Expenses', Icon: Receipt },
  { k: 'packing', label: 'Packing', Icon: CheckSquare },
  { k: 'camps', label: 'Camps', Icon: Tent },
  { k: 'reference', label: 'Reference', Icon: BookOpen },
];

export function TripView({
  meta, data, readiness, vehicles, vehicleIds, editable, deleteAction, isAdmin = false, people = [], allowedUserIds = [],
}: {
  meta: Meta; data: TripData; readiness: VehicleReadiness[]; vehicles: Vehicle[]; vehicleIds: string[]; editable: boolean; deleteAction: () => void;
  isAdmin?: boolean; people?: Person[]; allowedUserIds?: string[];
}) {
  const [tab, setTab] = useState('overview');
  const tripId = meta.id;

  return (
    <div>
      <nav className="mb-5 flex gap-1 overflow-x-auto rounded-xl border border-white/5 bg-ink-850 p-1">
        {TABS.map(({ k, label, Icon }) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition ${tab === k ? 'bg-amber text-ink-950' : 'text-slate-400 hover:text-slate-200'}`}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </nav>

      {tab === 'overview' && <Overview meta={meta} data={data} readiness={readiness} vehicles={vehicles} vehicleIds={vehicleIds} editable={editable} deleteAction={deleteAction} isAdmin={isAdmin} people={people} allowedUserIds={allowedUserIds} />}
      {tab === 'map' && (
        <div className="space-y-3">
          {editable && (
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-500">Amber = RV route, cyan = Wrangler route. Dashed = not yet calculated. Toggle which shows on the map.</p>
              <RouteEditor tripId={meta.id} stops={data.stops} />
            </div>
          )}
          <RouteControls tripId={meta.id} data={data} editable={editable} />
          <TripMap data={data} />
        </div>
      )}
      {tab === 'schedule' && <Schedule tripId={tripId} data={data} editable={editable} />}
      {tab === 'budget' && <Budget tripId={tripId} data={data} editable={editable} />}
      {tab === 'expenses' && <Expenses tripId={tripId} data={data} editable={editable} />}
      {tab === 'packing' && <Packing tripId={tripId} data={data} editable={editable} />}
      {tab === 'camps' && <Camps tripId={tripId} data={data} editable={editable} />}
      {tab === 'reference' && <Reference data={data} />}
    </div>
  );
}

/* ---------------- Overview ---------------- */
function Overview({ meta, data, readiness, vehicles, vehicleIds, editable, deleteAction, isAdmin, people, allowedUserIds }: { meta: Meta; data: TripData; readiness: VehicleReadiness[]; vehicles: Vehicle[]; vehicleIds: string[]; editable: boolean; deleteAction: () => void; isAdmin: boolean; people: Person[]; allowedUserIds: string[] }) {
  const m = useModal();
  const [restricted, setRestricted] = useState(!!meta.restricted);
  const facts: [string, string | undefined][] = [
    ['Rig', data.meta.rig], ['Toad', data.meta.toad], ['Start', data.meta.start || meta.startText || undefined],
    ['Duration', data.meta.duration || meta.durationText || undefined], ['Style', data.meta.style], ['RV miles', data.meta.rvMiles],
  ];
  return (
    <div className="space-y-5">
      <section className="card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-300">Trip details</h2>
          {editable && (
            <div className="flex items-center gap-2">
              <ImportTripButton tripId={meta.id} />
              <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => m.setOpen(true)}><Pencil className="h-3.5 w-3.5" /> Edit</button>
            </div>
          )}
        </div>
        <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {facts.filter(([, v]) => v).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b border-white/5 py-1.5 text-sm">
              <span className="text-slate-500">{k}</span><span className="text-right text-slate-200">{v}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="card p-5">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-300"><Gauge className="h-4 w-4 text-amber" /> Pre-trip readiness</h2>
        {readiness.length === 0 ? (
          <p className="text-sm text-slate-500">No vehicles linked. Edit the trip to link the RV and toad and see their maintenance status here.</p>
        ) : (
          <div className="space-y-2">
            {readiness.map((v) => {
              const sm = STATE_META[v.state];
              return (
                <div key={v.id} className="flex items-center justify-between rounded-xl border border-white/5 bg-ink-900 px-3 py-2.5">
                  <span className="flex items-center gap-2.5"><span className={`h-2.5 w-2.5 rounded-full ${sm.dot}`} /><span className="font-semibold text-slate-100">{v.name}</span></span>
                  <span className={`text-sm ${sm.text}`}>{v.headline}</span>
                </div>
              );
            })}
            <p className="pt-1 text-xs text-slate-500">Green = ready. Amber/red means open maintenance — check the vehicle in Fleet before you roll.</p>
          </div>
        )}
      </section>

      {editable && (
        <Modal open={m.open} onClose={m.onClose} title="Edit trip">
          <form action={A.updateTripMeta.bind(null, meta.id)} onSubmit={() => setTimeout(m.onClose, 50)} className="space-y-3">
            <div><label className="label">Name</label><input name="name" defaultValue={meta.name} className="input" required /></div>
            <div><label className="label">Subtitle</label><input name="subtitle" defaultValue={meta.subtitle ?? ''} className="input" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Start</label><input name="startText" defaultValue={meta.startText ?? ''} className="input" placeholder="~Aug 18, 2026" /></div>
              <div><label className="label">Duration</label><input name="durationText" defaultValue={meta.durationText ?? ''} className="input" placeholder="~2 months" /></div>
            </div>
            <div><label className="label">Status</label>
              <select name="status" defaultValue={meta.status} className="input">
                <option value="planning">Planning</option><option value="active">Active</option><option value="completed">Completed</option>
              </select>
            </div>
            <div>
              <label className="label">Vehicles on this trip</label>
              <div className="space-y-1.5">
                {vehicles.map((v) => (
                  <label key={v.id} className="flex items-center gap-2.5 text-sm text-slate-200">
                    <input type="checkbox" name="vehicleIds" value={v.id} defaultChecked={vehicleIds.includes(v.id)} className="h-4 w-4 accent-amber" />
                    {v.name}
                  </label>
                ))}
              </div>
            </div>

            {isAdmin && (
              <div className="rounded-xl border border-white/5 bg-ink-900 p-3">
                <label className="flex items-center gap-2.5 text-sm font-medium text-slate-200">
                  <input type="checkbox" name="restricted" checked={restricted} onChange={(e) => setRestricted(e.target.checked)} className="h-4 w-4 accent-amber" />
                  Restrict who can see this trip
                </label>
                {restricted && (
                  <div className="mt-3 space-y-1.5">
                    <div className="text-xs text-slate-500">Admins always see every trip. Choose who else can:</div>
                    {people.length === 0 && <div className="text-xs text-slate-500">No other members yet.</div>}
                    {people.map((p) => (
                      <label key={p.id} className="flex items-center gap-2.5 text-sm text-slate-200">
                        <input type="checkbox" name="allowedUserIds" value={p.id} defaultChecked={allowedUserIds.includes(p.id)} className="h-4 w-4 accent-amber" />
                        {p.name}
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button className="btn-primary btn-lg w-full">Save</button>
          </form>
          <button
            onClick={() => { if (confirm('Delete this whole trip? This cannot be undone.')) deleteAction(); }}
            className="mt-3 w-full rounded-xl border border-over/30 px-4 py-2.5 text-sm font-semibold text-over hover:bg-over/10"
          >
            Delete trip
          </button>
        </Modal>
      )}
    </div>
  );
}

/* ---------------- Schedule ---------------- */
function Schedule({ tripId, data, editable }: { tripId: string; data: TripData; editable: boolean }) {
  const router = useRouter();
  const m = useModal();
  const [edit, setEdit] = useState<number | null>(null);
  const row = edit !== null ? data.schedule[edit] : null;
  const action = edit !== null ? A.updateScheduleRow.bind(null, tripId, edit) : A.addScheduleRow.bind(null, tripId);
  const bases = data.stops.filter((s) => !s.groupId);

  return (
    <section className="card p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-300">Day-by-day schedule</h2>
        {editable && <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => { setEdit(null); m.setOpen(true); }}><Plus className="h-3.5 w-3.5" /> Add</button>}
      </div>
      <div className="divide-y divide-white/5">
        {data.schedule.map((r, i) => {
          const base = r.stopId ? bases.find((b) => b.id === r.stopId) : undefined;
          const places = base ? data.stops.filter((s) => s.groupId === base.id) : [];
          const color = base ? STOP_META[base.type]?.color : undefined;
          return (
            <div key={i} className="flex gap-3 py-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-ink-800 text-sm font-bold text-amber">{r.ph}</div>
              <div className="min-w-0 flex-1">
                <div className="text-xs text-slate-500">{r.days}</div>
                <div className="flex items-center gap-1.5 font-semibold text-slate-100">
                  {color && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />}
                  <span className="min-w-0 truncate">{r.where}</span>
                </div>
                {r.notes && <div className="mt-0.5 text-sm text-slate-400">{r.notes}</div>}
                {base && (
                  <div className="mt-1.5 rounded-lg border border-white/5 bg-ink-900/50 px-2.5 py-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Base camp · {base.name}</div>
                    {places.length > 0 && <div className="mt-0.5 text-xs text-slate-400">{places.length} {places.length === 1 ? 'place' : 'places'}: {places.slice(0, 8).map((p) => p.name).join(' · ')}{places.length > 8 ? ' …' : ''}</div>}
                  </div>
                )}
              </div>
              {editable && (
                <div className="flex shrink-0 items-center gap-0.5">
                  <div className="flex flex-col">
                    <button disabled={i === 0} onClick={() => A.moveScheduleRow(tripId, i, 'up').then(() => router.refresh())} className="text-slate-500 hover:text-slate-200 disabled:opacity-25" title="Move up"><ChevronUp className="h-4 w-4" /></button>
                    <button disabled={i === data.schedule.length - 1} onClick={() => A.moveScheduleRow(tripId, i, 'down').then(() => router.refresh())} className="text-slate-500 hover:text-slate-200 disabled:opacity-25" title="Move down"><ChevronDown className="h-4 w-4" /></button>
                  </div>
                  <button onClick={() => { setEdit(i); m.setOpen(true); }} className="btn-ghost !px-2 !py-1.5"><Pencil className="h-3.5 w-3.5" /></button>
                  <button onClick={() => { if (confirm('Delete this phase?')) A.deleteScheduleRow(tripId, i).then(() => router.refresh()); }} className="btn-ghost !px-2 !py-1.5 text-slate-400 hover:text-over"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              )}
            </div>
          );
        })}
        {data.schedule.length === 0 && <p className="py-3 text-sm text-slate-500">No schedule yet. Add your first phase.</p>}
      </div>
      {editable && (
        <Modal open={m.open} onClose={m.onClose} title={row ? 'Edit phase' : 'Add phase'}>
          <form action={action} onSubmit={() => setTimeout(m.onClose, 50)} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Phase #</label><input name="ph" defaultValue={row?.ph ?? ''} className="input" placeholder="1" /></div>
              <div><label className="label">Days</label><input name="days" defaultValue={row?.days ?? ''} className="input" placeholder="Aug 20–24 (~5)" /></div>
            </div>
            <div>
              <label className="label">Base camp (optional)</label>
              <select name="stopId" defaultValue={row?.stopId ?? ''} className="input">
                <option value="">— none —</option>
                {bases.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div><label className="label">Where</label><input name="where" defaultValue={row?.where ?? ''} className="input" placeholder="Leave blank to use the base camp’s name" /></div>
            <div><label className="label">Notes</label><input name="notes" defaultValue={row?.notes ?? ''} className="input" /></div>
            <button className="btn-primary btn-lg w-full">{row ? 'Save' : 'Add'}</button>
          </form>
        </Modal>
      )}
    </section>
  );
}

/* ---------------- Budget ---------------- */
function Budget({ tripId, data, editable }: { tripId: string; data: TripData; editable: boolean }) {
  const router = useRouter();
  const m = useModal();
  const [edit, setEdit] = useState<number | null>(null);
  const op = data.budget.reduce((s, b) => s + b.amount, 0);
  const extras = data.budgetExtras.reduce((s, b) => s + b.amount, 0);
  const row = edit !== null ? data.budget[edit] : null;
  const action = edit !== null ? A.updateBudgetRow.bind(null, tripId, edit) : A.addBudgetRow.bind(null, tripId);

  return (
    <section className="card p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-300">Budget — lean / optimized</h2>
        {editable && <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => { setEdit(null); m.setOpen(true); }}><Plus className="h-3.5 w-3.5" /> Add</button>}
      </div>
      <div className="divide-y divide-white/5">
        {data.budget.map((b, i) => (
          <div key={i} className="flex items-start justify-between gap-3 py-2.5">
            <div className="min-w-0"><div className="text-sm text-slate-200">{b.cat}</div>{b.note && <div className="text-xs text-slate-500">{b.note}</div>}</div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="font-bold tabular-nums text-slate-100">{b.amount ? money(b.amount) : '—'}</span>
              {editable && <>
                <button onClick={() => { setEdit(i); m.setOpen(true); }} className="text-slate-500 hover:text-slate-200"><Pencil className="h-3.5 w-3.5" /></button>
                <button onClick={() => A.deleteBudgetRow(tripId, i).then(() => router.refresh())} className="text-slate-500 hover:text-over"><Trash2 className="h-3.5 w-3.5" /></button>
              </>}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between rounded-xl bg-ink-800 px-4 py-3"><span className="font-semibold">Trip operating cost</span><span className="text-xl font-extrabold">{money(op)}</span></div>
      {data.budgetExtras.length > 0 && (
        <>
          <div className="mt-4 mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">On top of that</div>
          <div className="divide-y divide-white/5">
            {data.budgetExtras.map((b, i) => (
              <div key={i} className="flex items-start justify-between gap-3 py-2.5"><div><div className="text-sm text-slate-200">{b.cat}</div>{b.note && <div className="text-xs text-slate-500">{b.note}</div>}</div><span className="font-bold tabular-nums text-slate-100">{money(b.amount)}</span></div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between rounded-xl bg-ink-800 px-4 py-3"><span className="font-semibold">All-in (incl. gear + reserve)</span><span className="text-xl font-extrabold text-amber">{money(op + extras)}</span></div>
        </>
      )}
      {editable && (
        <Modal open={m.open} onClose={m.onClose} title={row ? 'Edit line' : 'Add budget line'}>
          <form action={action} onSubmit={() => setTimeout(m.onClose, 50)} className="space-y-3">
            <div><label className="label">Category</label><input name="cat" defaultValue={row?.cat ?? ''} className="input" required /></div>
            <div><label className="label">Amount ($)</label><input name="amount" inputMode="decimal" defaultValue={row?.amount ?? ''} className="input" /></div>
            <div><label className="label">Note</label><input name="note" defaultValue={row?.note ?? ''} className="input" /></div>
            <button className="btn-primary btn-lg w-full">{row ? 'Save' : 'Add'}</button>
          </form>
        </Modal>
      )}
    </section>
  );
}

/* ---------------- Expenses ---------------- */
function Expenses({ tripId, data, editable }: { tripId: string; data: TripData; editable: boolean }) {
  const router = useRouter();
  const spent = data.expenses.reduce((s, e) => s + e.amt, 0);
  const est = data.budget.reduce((s, b) => s + b.amount, 0);
  const pct = est ? Math.min(100, Math.round((spent / est) * 100)) : 0;
  const over = spent > est;
  // Categories and their estimates come from THIS trip's own budget lines (editable in the Budget tab),
  // plus any category you've already logged an expense against — nothing hardcoded or shared across trips.
  const budgetCats = data.budget.map((b) => b.cat).filter(Boolean);
  const allCats = Array.from(new Set([...budgetCats, ...data.expenses.map((e) => e.cat).filter(Boolean)]));
  const estFor = (c: string) => data.budget.find((b) => b.cat.toLowerCase() === c.toLowerCase())?.amount || 0;
  const roll: Record<string, number> = {};
  data.expenses.forEach((e) => (roll[e.cat] = (roll[e.cat] || 0) + e.amt));

  return (
    <div className="space-y-4">
      <div className="card flex items-center justify-between p-4">
        <div><div className="text-xs text-slate-500">Spent so far</div><div className="text-2xl font-extrabold">{money(spent)}</div></div>
        <div className="text-right"><div className="text-xs text-slate-500">Budget est.</div><div className={`text-2xl font-extrabold ${over ? 'text-over' : 'text-good'}`}>{money(est)}</div></div>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-ink-800"><div className={`h-full ${over ? 'bg-over' : 'bg-good'}`} style={{ width: `${pct}%` }} /></div>
      <p className="text-xs text-slate-500">{over ? `Over estimate by ${money(spent - est)}` : `Remaining: ${money(est - spent)}`} · {pct}% of budget</p>

      {editable && (
        <div className="card p-4">
          <h3 className="mb-3 text-sm font-semibold text-slate-300">Log an expense</h3>
          <form action={A.addExpense.bind(null, tripId)} className="space-y-2">
            <div className="grid grid-cols-[1.3fr_1fr_auto] gap-2">
              <input name="cat" list={`cats-${tripId}`} placeholder="Category" defaultValue={budgetCats[0] || ''} className="input !mb-0" />
              <input name="amt" inputMode="decimal" placeholder="$ amount" className="input !mb-0" />
              <button className="btn-primary">Add</button>
            </div>
            <datalist id={`cats-${tripId}`}>{allCats.map((c) => <option key={c} value={c} />)}</datalist>
            <input name="note" placeholder="note (optional) — e.g. Moab fill-up" className="input !mb-0" />
          </form>
        </div>
      )}

      <div className="card p-4">
        <h3 className="mb-2 text-sm font-semibold text-slate-300">By category</h3>
        {allCats.length === 0 ? (
          <p className="text-sm text-slate-500">Add lines in the Budget tab (or log an expense) to see a per-category breakdown here.</p>
        ) : (
          <div className="divide-y divide-white/5">
            {allCats.map((c) => {
              const est2 = estFor(c);
              const spentC = roll[c] || 0;
              return (
                <div key={c} className="flex items-center justify-between py-2 text-sm">
                  <div className="text-slate-300">{c}{est2 > 0 && <div className="text-xs text-slate-500">vs {money(est2)} budgeted</div>}</div>
                  <div className={`font-bold tabular-nums ${spentC > est2 && est2 > 0 ? 'text-over' : 'text-slate-100'}`}>{money(spentC)}</div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card p-4">
        <h3 className="mb-2 text-sm font-semibold text-slate-300">Log</h3>
        {data.expenses.length === 0 ? <p className="text-sm text-slate-500">No expenses yet.</p> : (
          <div className="divide-y divide-white/5">
            {[...data.expenses].reverse().map((e) => (
              <div key={e.id} className="flex items-center justify-between py-2 text-sm">
                <div>{e.cat}{e.note ? <span className="text-slate-500"> · {e.note}</span> : ''}<div className="text-xs text-slate-600">{e.date}</div></div>
                <div className="flex items-center gap-3"><b className="tabular-nums">{money(e.amt)}</b>{editable && <button onClick={() => A.deleteExpense(tripId, e.id).then(() => router.refresh())} className="text-over">✕</button>}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------- Packing ---------------- */
function Packing({ tripId, data, editable }: { tripId: string; data: TripData; editable: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState<Record<number, boolean>>({ 0: true });
  const listModal = useModal();
  const key = (sec: string, item: string) => sec + '|' + item;

  return (
    <div className="space-y-2">
      <div className="mb-1 flex items-center justify-between">
        <p className="text-xs text-slate-500">Tap items to check them off — saved for everyone on the trip.</p>
        {editable && (
          <div className="flex items-center gap-2">
            <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => listModal.setOpen(true)}><Plus className="h-3.5 w-3.5" /> Add list</button>
            {data.checklists.length > 0 && <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => { if (confirm('Clear all checkmarks?')) A.resetChecks(tripId).then(() => router.refresh()); }}><RotateCcw className="h-3.5 w-3.5" /> Reset</button>}
          </div>
        )}
      </div>
      {data.checklists.map((sec, si) => {
        const total = sec.items.length;
        const done = sec.items.filter((it) => data.checkState[key(sec.section, it)]).length;
        const isOpen = open[si] ?? false;
        return (
          <div key={si} className="overflow-hidden rounded-xl border border-white/5">
            <button onClick={() => setOpen({ ...open, [si]: !isOpen })} className="flex w-full items-center justify-between bg-ink-850 px-4 py-3 text-left">
              <span className="font-semibold text-slate-200">{sec.section}</span>
              <span className="flex items-center gap-2 text-xs text-slate-500">{done}/{total}<ChevronDown className={`h-4 w-4 transition ${isOpen ? 'rotate-180' : ''}`} /></span>
            </button>
            {isOpen && (
              <div className="bg-ink-900/50">
                {sec.items.map((it) => {
                  const on = !!data.checkState[key(sec.section, it)];
                  return (
                    <div key={it} className="flex items-center gap-3 border-t border-white/5 px-4 py-2.5 hover:bg-white/5">
                      <button disabled={!editable} onClick={() => A.toggleCheck(tripId, key(sec.section, it)).then(() => router.refresh())}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-default">
                        <span className={`grid h-5 w-5 shrink-0 place-items-center rounded border ${on ? 'border-good bg-good text-ink-950' : 'border-slate-600'}`}>{on ? '✓' : ''}</span>
                        <span className={`text-sm ${on ? 'text-slate-500 line-through' : 'text-slate-200'}`}>{it}</span>
                      </button>
                      {editable && <button onClick={() => A.deleteChecklistItem(tripId, sec.section, it).then(() => router.refresh())} className="shrink-0 text-slate-600 hover:text-over" title="Remove item"><Trash2 className="h-3.5 w-3.5" /></button>}
                    </div>
                  );
                })}
                {editable && (
                  <form action={A.addChecklistItem.bind(null, tripId, sec.section)} className="flex items-center gap-2 border-t border-white/5 px-4 py-2.5">
                    <input name="item" placeholder="Add an item…" className="input !mb-0 flex-1 !py-1.5 text-sm" />
                    <button className="btn-ghost !px-2.5 !py-1.5 text-xs" title="Add item"><Plus className="h-3.5 w-3.5" /></button>
                    <button type="button" onClick={() => { if (confirm(`Delete the "${sec.section}" list?`)) A.deleteChecklistSection(tripId, sec.section).then(() => router.refresh()); }} className="text-slate-600 hover:text-over" title="Delete this whole list"><Trash2 className="h-4 w-4" /></button>
                  </form>
                )}
              </div>
            )}
          </div>
        );
      })}
      {data.checklists.length === 0 && <p className="card p-5 text-sm text-slate-500">No checklists yet.{editable ? ' Tap “Add list” to make your first one.' : ''}</p>}

      {editable && (
        <Modal open={listModal.open} onClose={listModal.onClose} title="Add a checklist">
          <form action={A.addChecklistSection.bind(null, tripId)} onSubmit={() => setTimeout(listModal.onClose, 50)} className="space-y-3">
            <div><label className="label">List name</label><input name="section" className="input" placeholder="e.g. Kitchen, Tools, Documents" required /></div>
            <button className="btn-primary btn-lg w-full">Add list</button>
          </form>
        </Modal>
      )}
    </div>
  );
}

/* ---------------- Camps ---------------- */
function StopCard({
  tripId, s, data, editable, rvIds, jeepIds, bases,
  nested = false, childCount = 0, collapsed = false, onToggle,
  reorderable = false, canUp = false, canDown = false,
}: {
  tripId: string; s: TripStop; data: TripData; editable: boolean;
  rvIds: Set<string>; jeepIds: Set<string>; bases: TripStop[];
  nested?: boolean; childCount?: number; collapsed?: boolean; onToggle?: () => void;
  reorderable?: boolean; canUp?: boolean; canDown?: boolean;
}) {
  const router = useRouter();
  const editM = useModal();
  const log = data.campLog[s.id] || {};
  const color = STOP_META[s.type]?.color || '#888';
  const groupOpts = bases.filter((b) => b.id !== s.id);

  return (
    <div className={`card p-4 ${nested ? '!bg-ink-900/60' : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="chip" style={{ background: color + '22', color }}>{s.tag || s.type}</span>
          {childCount > 0 && onToggle && (
            <button onClick={onToggle} className="chip bg-white/5 text-slate-300" title={collapsed ? 'Show nested places' : 'Hide nested places'}>
              <ChevronDown className={`h-3.5 w-3.5 transition ${collapsed ? '-rotate-90' : ''}`} /> {childCount} nested
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {editable && (
            <>
              {reorderable && (
                <div className="flex items-center">
                  <button disabled={!canUp} onClick={() => A.moveStop(tripId, s.id, 'up').then(() => router.refresh())} className="text-slate-500 hover:text-slate-200 disabled:opacity-25" title="Move up"><ChevronUp className="h-4 w-4" /></button>
                  <button disabled={!canDown} onClick={() => A.moveStop(tripId, s.id, 'down').then(() => router.refresh())} className="text-slate-500 hover:text-slate-200 disabled:opacity-25" title="Move down"><ChevronDown className="h-4 w-4" /></button>
                </div>
              )}
              <button
                onClick={() => A.setStopRoute(tripId, s.id, !rvIds.has(s.id), 'rv').then(() => router.refresh())}
                className="chip" style={rvIds.has(s.id) ? { background: '#F5A62322', color: '#F5A623' } : { background: 'rgba(255,255,255,.05)', color: '#64748b' }}
                title={rvIds.has(s.id) ? 'On the RV route' : 'Add to RV route'}
              ><Truck className="h-3.5 w-3.5" /> RV</button>
              <button
                onClick={() => A.setStopRoute(tripId, s.id, !jeepIds.has(s.id), 'jeep').then(() => router.refresh())}
                className="chip" style={jeepIds.has(s.id) ? { background: '#22d3ee22', color: '#22d3ee' } : { background: 'rgba(255,255,255,.05)', color: '#64748b' }}
                title={jeepIds.has(s.id) ? 'On the Wrangler route' : 'Add to Wrangler route'}
              ><Compass className="h-3.5 w-3.5" /> Jeep</button>
              <button onClick={() => editM.setOpen(true)} className="text-slate-500 hover:text-slate-200" title="Edit place"><Pencil className="h-4 w-4" /></button>
              <button onClick={() => { if (confirm(`Delete "${s.name}"?`)) A.deleteStop(tripId, s.id).then(() => router.refresh()); }} className="text-slate-500 hover:text-over" title="Delete place"><Trash2 className="h-4 w-4" /></button>
            </>
          )}
        </div>
      </div>
      <h3 className="mt-1.5 font-bold text-slate-100">{s.name}</h3>
      {s.warn && <p className="mt-1 text-sm text-soon">⚠️ {s.warn}</p>}
      <p className="mt-1 text-sm text-slate-400">{s.body}</p>
      <p className="mt-1.5 text-xs text-slate-600">{s.lat.toFixed(4)}, {s.lng.toFixed(4)}{s.approx ? ' · approx' : ''} · <a href={`https://www.google.com/maps?q=${s.lat},${s.lng}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-amber">open in maps <ExternalLink className="h-3 w-3" /></a></p>
      {editable && (
        <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-white/5 pt-3">
          <button onClick={() => A.setCampLog(tripId, s.id, 'visited', !log.visited).then(() => router.refresh())} className={`chip ${log.visited ? 'bg-good/15 text-good' : 'bg-white/5 text-slate-400'}`}>{log.visited ? '✓ visited' : 'mark visited'}</button>
          <div className="flex items-center gap-0.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} onClick={() => A.setCampLog(tripId, s.id, 'rating', String(n)).then(() => router.refresh())}>
                <Star className={`h-4 w-4 ${Number(log.rating) >= n ? 'fill-amber text-amber' : 'text-slate-600'}`} />
              </button>
            ))}
          </div>
          <input defaultValue={log.note || ''} placeholder="your notes…" onBlur={(e) => { if (e.target.value !== (log.note || '')) A.setCampLog(tripId, s.id, 'note', e.target.value).then(() => router.refresh()); }} className="input !mb-0 flex-1 !py-2 text-sm" />
        </div>
      )}
      {editable && groupOpts.length > 0 && (
        <div className="mt-2 flex items-center gap-2 text-xs">
          <span className="shrink-0 text-slate-500">Group under</span>
          <select
            value={s.groupId || ''}
            onChange={(e) => A.setStopGroup(tripId, s.id, e.target.value || null).then(() => router.refresh())}
            className="input !mb-0 !py-1.5 text-xs"
          >
            <option value="">— none (own base) —</option>
            {groupOpts.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
      )}

      {editable && (
        <Modal open={editM.open} onClose={editM.onClose} title="Edit place">
          <form action={A.updateStop.bind(null, tripId, s.id)} onSubmit={() => setTimeout(editM.onClose, 50)} className="space-y-3">
            <div><label className="label">Name</label><input name="name" defaultValue={s.name} className="input" required /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Type</label>
                <select name="type" defaultValue={s.type} className="input">
                  <option value="boon">Boondocking</option>
                  <option value="park">Park / stop</option>
                  <option value="service">Service (dump/water/hookups)</option>
                  <option value="jeep">Jeep-only</option>
                  <option value="home">Home</option>
                </select>
              </div>
              <div><label className="label">Tag</label><input name="tag" defaultValue={s.tag ?? ''} className="input" placeholder="Boondocking · Moab" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Latitude</label><input name="lat" inputMode="decimal" defaultValue={s.lat} className="input" /></div>
              <div><label className="label">Longitude</label><input name="lng" inputMode="decimal" defaultValue={s.lng} className="input" /></div>
            </div>
            <div><label className="label">Notes</label><input name="body" defaultValue={s.body ?? ''} className="input" /></div>
            <div><label className="label">Warning (optional)</label><input name="warn" defaultValue={s.warn ?? ''} className="input" /></div>
            <button className="btn-primary btn-lg w-full">Save</button>
          </form>
        </Modal>
      )}
    </div>
  );
}

function Camps({ tripId, data, editable }: { tripId: string; data: TripData; editable: boolean }) {
  const router = useRouter();
  const m = useModal();
  const rvIds = new Set(routedStops(data.stops).map((s) => s.id));
  const jeepIds = new Set(routedStopsJeep(data.stops).map((s) => s.id));
  const topLevel = data.stops.filter((s) => !s.groupId);
  const anyGrouped = data.stops.some((s) => s.groupId);
  const [view, setView] = useState<'grouped' | 'type'>(anyGrouped ? 'grouped' : 'type');
  const [filter, setFilter] = useState<string>('all');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const toggle = (id: string) => setCollapsed((c) => ({ ...c, [id]: !c[id] }));

  const FILTERS = [{ k: 'all', label: 'All' }, { k: 'boon', label: '⛺ Boondocking' }, { k: 'park', label: '🏞️ Parks' }, { k: 'service', label: '🚿 Service' }, { k: 'jeep', label: '🧭 Jeep-only' }];
  const flat = data.stops.filter((s) => s.id !== 'home' && (filter === 'all' || s.type === filter));
  const cardProps = { tripId, data, editable, rvIds, jeepIds, bases: topLevel };

  async function doAutoGroup() {
    await A.autoGroupStops(tripId);
    setView('grouped');
    router.refresh();
  }

  const viewTab = (k: 'grouped' | 'type', label: string) => (
    <button onClick={() => setView(k)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${view === k ? 'bg-amber text-ink-950' : 'text-slate-400 hover:text-slate-200'}`}>{label}</button>
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1 rounded-xl border border-white/5 bg-ink-850 p-1">
          {viewTab('grouped', 'Grouped')}
          {viewTab('type', 'By type')}
        </div>
        <div className="flex items-center gap-2">
          {editable && view === 'grouped' && <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={doAutoGroup} title="Nest each place under its nearest region base"><Route className="h-3.5 w-3.5" /> Auto-group</button>}
          {editable && <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => m.setOpen(true)}><Plus className="h-3.5 w-3.5" /> Add place</button>}
        </div>
      </div>

      {view === 'type' ? (
        <>
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <button key={f.k} onClick={() => setFilter(f.k)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${f.k === filter ? 'border-amber text-white' : 'border-white/10 text-slate-400'}`}>{f.label}</button>
            ))}
          </div>
          {flat.map((s) => <StopCard key={s.id} s={s} {...cardProps} />)}
          {flat.length === 0 && <p className="card p-5 text-sm text-slate-500">No places in this filter yet.</p>}
        </>
      ) : (
        <>
          {editable && !anyGrouped && topLevel.length > 2 && (
            <p className="card p-3 text-xs text-slate-500">Everything’s at the top level right now. Tap <span className="font-semibold text-slate-300">Auto-group</span> to tuck each boondocking spot and Jeep day-trip under its nearest region base — or set each one’s base with the “Group under” picker on its card.</p>
          )}
          {topLevel.map((base, bi) => {
            const children = data.stops.filter((s) => s.groupId === base.id);
            const isCol = !!collapsed[base.id];
            return (
              <div key={base.id} className="space-y-2">
                <StopCard s={base} {...cardProps} childCount={children.length} collapsed={isCol} onToggle={() => toggle(base.id)} reorderable canUp={bi > 0} canDown={bi < topLevel.length - 1} />
                {!isCol && children.length > 0 && (
                  <div className="ml-3 space-y-2 border-l-2 border-white/10 pl-3">
                    {children.map((c, ci) => <StopCard key={c.id} s={c} {...cardProps} nested reorderable canUp={ci > 0} canDown={ci < children.length - 1} />)}
                  </div>
                )}
              </div>
            );
          })}
          {topLevel.length === 0 && <p className="card p-5 text-sm text-slate-500">No places yet.</p>}
        </>
      )}

      {editable && (
        <Modal open={m.open} onClose={m.onClose} title="Add a place">
          <form action={A.addStop.bind(null, tripId)} onSubmit={() => setTimeout(m.onClose, 50)} className="space-y-3">
            <div><label className="label">Name</label><input name="name" className="input" required /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Type</label><select name="type" className="input"><option value="boon">Boondocking</option><option value="park">Park / stop</option><option value="service">Service (dump/water/hookups)</option><option value="jeep">Jeep-only</option><option value="home">Home</option></select></div>
              <div><label className="label">Tag</label><input name="tag" className="input" placeholder="Boondocking · Moab" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Latitude</label><input name="lat" inputMode="decimal" className="input" placeholder="38.573" /></div>
              <div><label className="label">Longitude</label><input name="lng" inputMode="decimal" className="input" placeholder="-109.55" /></div>
            </div>
            <div><label className="label">Notes</label><input name="body" className="input" /></div>
            <div><label className="label">Warning (optional)</label><input name="warn" className="input" /></div>
            {topLevel.length > 0 && (
              <div><label className="label">Group under (optional)</label>
                <select name="groupId" className="input"><option value="">— none (its own base) —</option>{topLevel.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
              </div>
            )}
            <button className="btn-primary btn-lg w-full">Add place</button>
          </form>
        </Modal>
      )}
    </div>
  );
}

/* ---------------- Reference ---------------- */
function Reference({ data }: { data: TripData }) {
  return (
    <div className="space-y-4">
      {data.reference.map((block, i) => (
        <section key={i} className="card p-5">
          <h3 className="mb-2 font-bold text-slate-100">{block.h}</h3>
          <div className="divide-y divide-white/5">
            {block.rows.map(([k, v], j) => (
              <div key={j} className="flex justify-between gap-4 py-2 text-sm"><span className="w-2/5 shrink-0 font-medium text-slate-300">{k}</span><span className="text-right text-slate-400">{v}</span></div>
            ))}
          </div>
        </section>
      ))}
      {data.reference.length === 0 && <p className="card p-5 text-sm text-slate-500">No reference notes yet.</p>}
    </div>
  );
}
