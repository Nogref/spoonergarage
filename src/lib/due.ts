import { addMonths, differenceInCalendarDays } from 'date-fns';
import { getOptions } from './options';

export type DueState = 'good' | 'soon' | 'overdue';
export type VehicleState = 'good' | 'soon' | 'overdue' | 'stored';

// Default "due soon" windows come from the App's Configuration tab (per-item overrides win).
function soonDefaults() {
  const o = getOptions();
  return { miles: o.soon_miles, days: o.soon_days, hours: o.soon_hours };
}

export interface OdoLike {
  miles: number;
  readingDate: Date;
}

export interface VehicleLike {
  status: string;
  avgMilesPerYear: number;
}

export interface ItemLike {
  id: string;
  type: string;
  category: string;
  intervalMiles: number | null;
  intervalMonths: number | null;
  intervalHours: number | null;
  soonMiles: number | null;
  soonDays: number | null;
  soonHours: number | null;
  lastDoneMiles: number | null;
  lastDoneHours: number | null;
  lastDoneDate: Date | null;
  active: boolean;
}

/**
 * Estimate a vehicle's current mileage by projecting from the latest real
 * reading at the vehicle's average rate. Storage pauses the projection.
 */
export function estimateMiles(vehicle: VehicleLike, latest: OdoLike | null | undefined, now = new Date()): { miles: number | null; estimated: boolean } {
  if (!latest) return { miles: null, estimated: false };
  if (vehicle.status === 'in_storage') return { miles: latest.miles, estimated: false };
  const days = Math.max(0, differenceInCalendarDays(now, latest.readingDate));
  const perDay = (vehicle.avgMilesPerYear || 0) / 365;
  const projected = latest.miles + perDay * days;
  const estimated = days > 0 && perDay > 0;
  return { miles: Math.round(projected), estimated };
}

export interface ItemStatus {
  state: DueState;
  milesLeft: number | null; // miles until due (negative = over)
  daysLeft: number | null; // days until due (negative = over)
  hoursLeft: number | null; // run-hours until due (negative = over)
  reason: 'miles' | 'date' | 'hours' | null; // which threshold is driving the status
  milesProgress: number | null; // 0..1 through the mileage interval
  daysProgress: number | null;
  hoursProgress: number | null;
  nextDueMiles: number | null;
  nextDueDate: Date | null;
  nextDueHours: number | null;
}

/**
 * Compute due status for a single service item using "whichever comes first".
 * `currentMiles` is the estimated current odometer; may be null if unknown.
 * If the vehicle is in storage, mileage is ignored (only date drives status).
 */
export function itemStatus(
  item: ItemLike,
  currentMiles: number | null,
  vehicleStored: boolean,
  now = new Date(),
  currentHours: number | null = null,
): ItemStatus {
  const defaults = soonDefaults();
  const soonMiles = item.soonMiles ?? defaults.miles;
  const soonDays = item.soonDays ?? defaults.days;
  const soonHours = item.soonHours ?? defaults.hours;

  let milesLeft: number | null = null;
  let nextDueMiles: number | null = null;
  let milesProgress: number | null = null;
  if (item.intervalMiles && !vehicleStored && currentMiles !== null && item.lastDoneMiles !== null) {
    nextDueMiles = item.lastDoneMiles + item.intervalMiles;
    milesLeft = nextDueMiles - currentMiles;
    const used = currentMiles - item.lastDoneMiles;
    milesProgress = Math.min(1, Math.max(0, used / item.intervalMiles));
  }

  let hoursLeft: number | null = null;
  let nextDueHours: number | null = null;
  let hoursProgress: number | null = null;
  if (item.intervalHours && currentHours !== null && item.lastDoneHours !== null) {
    nextDueHours = item.lastDoneHours + item.intervalHours;
    hoursLeft = nextDueHours - currentHours;
    const usedH = currentHours - item.lastDoneHours;
    hoursProgress = Math.min(1, Math.max(0, usedH / item.intervalHours));
  }

  let daysLeft: number | null = null;
  let nextDueDate: Date | null = null;
  let daysProgress: number | null = null;
  if (item.intervalMonths && item.lastDoneDate) {
    nextDueDate = addMonths(item.lastDoneDate, item.intervalMonths);
    daysLeft = differenceInCalendarDays(nextDueDate, now);
    const totalDays = Math.max(1, differenceInCalendarDays(nextDueDate, item.lastDoneDate));
    const usedDays = differenceInCalendarDays(now, item.lastDoneDate);
    daysProgress = Math.min(1, Math.max(0, usedDays / totalDays));
  }

  // Determine state per branch
  const milesState: DueState | null =
    milesLeft === null ? null : milesLeft <= 0 ? 'overdue' : milesLeft <= soonMiles ? 'soon' : 'good';
  const dateState: DueState | null =
    daysLeft === null ? null : daysLeft <= 0 ? 'overdue' : daysLeft <= soonDays ? 'soon' : 'good';
  const hoursState: DueState | null =
    hoursLeft === null ? null : hoursLeft <= 0 ? 'overdue' : hoursLeft <= soonHours ? 'soon' : 'good';

  // Whichever is worse wins; track which threshold drove it
  const rank: Record<DueState, number> = { good: 0, soon: 1, overdue: 2 };
  let state: DueState = 'good';
  let reason: 'miles' | 'date' | 'hours' | null = null;
  for (const [branch, s] of [['miles', milesState], ['date', dateState], ['hours', hoursState]] as const) {
    if (s && rank[s] >= rank[state]) {
      if (s !== 'good' || reason === null) {
        state = s;
        if (s !== 'good') reason = branch;
      }
    }
  }
  if (state === 'good') reason = null;

  return { state, milesLeft, daysLeft, hoursLeft, reason, milesProgress, daysProgress, hoursProgress, nextDueMiles, nextDueDate, nextDueHours };
}

/** Roll individual item states up to an overall vehicle state. */
export function rollupVehicleState(vehicleStatus: string, itemStates: DueState[]): VehicleState {
  if (vehicleStatus === 'in_storage') {
    // Storage: only escalate for overdue date-based items; otherwise show stored.
    return itemStates.includes('overdue') ? 'overdue' : 'stored';
  }
  if (itemStates.includes('overdue')) return 'overdue';
  if (itemStates.includes('soon')) return 'soon';
  return 'good';
}

export function complianceStatus(expiresOn: Date, reminderDays: number, now = new Date()): { state: DueState; label: string; daysLeft: number } {
  const daysLeft = differenceInCalendarDays(expiresOn, now);
  const state: DueState = daysLeft <= 0 ? 'overdue' : daysLeft <= reminderDays ? 'soon' : 'good';
  const label = daysLeft <= 0 ? `Expired ${Math.abs(daysLeft)} days ago` : `${daysLeft} days left`;
  return { state, label, daysLeft };
}

export function humanDue(s: ItemStatus, stored: boolean): string {
  if (stored && s.reason === 'miles') return 'Paused (in storage)';
  if (s.state === 'good') {
    const bits: string[] = [];
    if (s.milesLeft !== null) bits.push(`${s.milesLeft.toLocaleString()} mi`);
    if (s.hoursLeft !== null) bits.push(`${s.hoursLeft.toLocaleString()} hrs`);
    if (s.daysLeft !== null) bits.push(`${s.daysLeft} days`);
    return bits.length ? `${bits.join(' or ')} left` : 'On track';
  }
  const parts: string[] = [];
  if (s.reason === 'miles' && s.milesLeft !== null) {
    parts.push(s.milesLeft <= 0 ? `${Math.abs(s.milesLeft).toLocaleString()} mi over` : `${s.milesLeft.toLocaleString()} mi left`);
  }
  if (s.reason === 'hours' && s.hoursLeft !== null) {
    parts.push(s.hoursLeft <= 0 ? `${Math.abs(s.hoursLeft).toLocaleString()} hrs over` : `${s.hoursLeft.toLocaleString()} hrs left`);
  }
  if (s.reason === 'date' && s.daysLeft !== null) {
    parts.push(s.daysLeft <= 0 ? `${Math.abs(s.daysLeft)} days over` : `${s.daysLeft} days left`);
  }
  return parts.join(' · ') || (s.state === 'overdue' ? 'Overdue' : 'Due soon');
}
