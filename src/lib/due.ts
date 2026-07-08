import { addMonths, differenceInCalendarDays } from 'date-fns';

export type DueState = 'good' | 'soon' | 'overdue';
export type VehicleState = 'good' | 'soon' | 'overdue' | 'stored';

const GLOBAL_SOON_MILES = Number(process.env.REMINDER_SOON_MILES ?? 500);
const GLOBAL_SOON_DAYS = Number(process.env.REMINDER_SOON_DAYS ?? 30);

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
  soonMiles: number | null;
  soonDays: number | null;
  lastDoneMiles: number | null;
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
  reason: 'miles' | 'date' | null; // which threshold is driving the status
  milesProgress: number | null; // 0..1 through the mileage interval
  daysProgress: number | null;
  nextDueMiles: number | null;
  nextDueDate: Date | null;
}

/**
 * Compute due status for a single service item using "whichever comes first".
 * `currentMiles` is the estimated current odometer; may be null if unknown.
 * If the vehicle is in storage, mileage is ignored (only date drives status).
 */
export function itemStatus(item: ItemLike, currentMiles: number | null, vehicleStored: boolean, now = new Date()): ItemStatus {
  const soonMiles = item.soonMiles ?? GLOBAL_SOON_MILES;
  const soonDays = item.soonDays ?? GLOBAL_SOON_DAYS;

  let milesLeft: number | null = null;
  let nextDueMiles: number | null = null;
  let milesProgress: number | null = null;
  if (item.intervalMiles && !vehicleStored && currentMiles !== null && item.lastDoneMiles !== null) {
    nextDueMiles = item.lastDoneMiles + item.intervalMiles;
    milesLeft = nextDueMiles - currentMiles;
    const used = currentMiles - item.lastDoneMiles;
    milesProgress = Math.min(1, Math.max(0, used / item.intervalMiles));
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

  // Whichever is worse wins; track which threshold drove it
  const rank: Record<DueState, number> = { good: 0, soon: 1, overdue: 2 };
  let state: DueState = 'good';
  let reason: 'miles' | 'date' | null = null;
  for (const [branch, s] of [['miles', milesState], ['date', dateState]] as const) {
    if (s && rank[s] >= rank[state]) {
      if (s !== 'good' || reason === null) {
        state = s;
        if (s !== 'good') reason = branch;
      }
    }
  }
  if (state === 'good') reason = null;

  return { state, milesLeft, daysLeft, reason, milesProgress, daysProgress, nextDueMiles, nextDueDate };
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
    if (s.milesLeft !== null && s.daysLeft !== null) {
      return `${s.milesLeft.toLocaleString()} mi or ${s.daysLeft} days left`;
    }
    if (s.milesLeft !== null) return `${s.milesLeft.toLocaleString()} mi left`;
    if (s.daysLeft !== null) return `${s.daysLeft} days left`;
    return 'On track';
  }
  const parts: string[] = [];
  if (s.reason === 'miles' && s.milesLeft !== null) {
    parts.push(s.milesLeft <= 0 ? `${Math.abs(s.milesLeft).toLocaleString()} mi over` : `${s.milesLeft.toLocaleString()} mi left`);
  }
  if (s.reason === 'date' && s.daysLeft !== null) {
    parts.push(s.daysLeft <= 0 ? `${Math.abs(s.daysLeft)} days over` : `${s.daysLeft} days left`);
  }
  return parts.join(' · ') || (s.state === 'overdue' ? 'Overdue' : 'Due soon');
}
