// Client-safe trip types & constants (no server imports).

export type StopType = 'home' | 'park' | 'boon' | 'service' | 'jeep';

export interface TripStop {
  id: string;
  type: StopType;
  name: string;
  lat: number;
  lng: number;
  tag?: string;
  warn?: string;
  body: string;
  approx?: boolean;
  route?: boolean;      // on the RV (motorhome) route line?
  routeJeep?: boolean;  // on the Wrangler (day-trip) route line?
  groupId?: string;     // base camp this place is nested under (its parent stop's id)
}

export type RouteMode = 'rv' | 'jeep';

/** The ordered stops making up the RV route line.
 *  Uses explicit `route` flags; falls back to home + parks (the base camps) when none are set. */
export function routedStops(stops: TripStop[]): TripStop[] {
  const flagged = stops.filter((s) => s.route === true);
  if (flagged.length >= 2) return flagged;
  return stops.filter((s) => s.type === 'home' || s.type === 'park');
}

/** Is this stop on the Wrangler day-trip route? Jeep-type stops are on by default; any stop can be
 *  explicitly added (routeJeep=true) or removed (routeJeep=false). */
export function isJeepMember(s: TripStop): boolean {
  return s.routeJeep === true || (s.routeJeep === undefined && s.type === 'jeep');
}

/** All Wrangler day-trip members across the trip (used by the route editor list). */
export function routedStopsJeep(stops: TripStop[]): TripStop[] {
  return stops.filter(isJeepMember);
}

/** Ordered stops for whichever route mode. */
export function routedStopsFor(stops: TripStop[], mode: RouteMode): TripStop[] {
  return mode === 'jeep' ? routedStopsJeep(stops) : routedStops(stops);
}

/** The Wrangler day-trip stops nested under one base camp (in trip order). */
export function jeepStopsForBase(stops: TripStop[], baseId: string): TripStop[] {
  return stops.filter((s) => s.groupId === baseId && isJeepMember(s));
}

/** Base camps (top-level stops) that have at least one Wrangler day-trip nested under them. */
export function jeepBases(stops: TripStop[]): TripStop[] {
  return stops.filter((b) => !b.groupId && jeepStopsForBase(stops, b.id).length > 0);
}

export interface ScheduleRow { ph: string; days: string; where: string; notes: string; stopId?: string }

/** A dotted tether: [pointOnRoad, actualOffGridCoord]. */
export type Connector = [[number, number], [number, number]];
export interface BudgetRow { cat: string; amount: number; note?: string }
export interface ChecklistSection { section: string; items: string[] }
export interface ReferenceBlock { h: string; rows: [string, string][] }
export interface Expense { id: number; cat: string; amt: number; note?: string; date: string }
export interface CampLogEntry { visited?: boolean; rating?: string; note?: string }

export interface TripMeta {
  title?: string;
  rig?: string;
  toad?: string;
  start?: string;
  duration?: string;
  style?: string;
  rvMiles?: string;
  operating?: number;
}

export interface RouteLeg { from: string; to: string; miles: number; minutes: number }
export interface RouteInfo { totalMiles: number; totalMinutes: number; profile: string; computedAt: string; stale?: boolean }

/** One base camp's Wrangler day-trip loop (base → its jeep stops → back to base). */
export interface RouteGroup {
  baseId: string;
  baseName: string;
  geometry: [number, number][];
  legs: RouteLeg[];
  totalMiles: number;
  totalMinutes: number;
  connectors?: Connector[]; // dotted tethers to off-grid stops on this loop
}

export interface TripData {
  meta: TripMeta;
  routeOutbound: [number, number][];
  routeHome: [number, number][];
  // Cached road-following routes from OpenRouteService, so they render offline.
  // RV (motorhome, truck profile):
  routeGeometry?: [number, number][]; // [lat, lng] points along real roads
  routeLegs?: RouteLeg[];
  routeInfo?: RouteInfo;
  routeConnectors?: Connector[]; // dotted tethers to off-grid RV stops
  // Wrangler (day-trips, car profile) — one loop per base camp, so day-trips route from where you're parked:
  routeJeepGroups?: RouteGroup[];
  routeInfoJeep?: RouteInfo; // aggregate across all day-trip loops (+ stale flag)
  stops: TripStop[];
  schedule: ScheduleRow[];
  budget: BudgetRow[];
  budgetExtras: BudgetRow[];
  checklists: ChecklistSection[];
  reference: ReferenceBlock[];
  expenses: Expense[];
  campLog: Record<string, CampLogEntry>;
  checkState: Record<string, boolean>;
}

export const STOP_META: Record<StopType, { label: string; color: string }> = {
  home: { label: 'Home', color: '#a855f7' },
  park: { label: 'Park / stop', color: '#22c55e' },
  boon: { label: 'Boondocking', color: '#38bdf8' },
  service: { label: 'Service (dump/water/hookups)', color: '#f472b6' },
  jeep: { label: 'Jeep-only / caution', color: '#F5A623' },
};

export const JEEP_LINE_COLOR = '#22d3ee';
export const RV_LINE_COLOR = '#F5A623';

export const EXPENSE_CATS = ['Fuel (RV)', 'Fuel (Jeep)', 'Propane', 'Groceries', 'Camping/dump', 'Park/permit', 'Misc'];

export const EXPENSE_CAT_ESTIMATES: Record<string, number> = {
  'Fuel (RV)': 2480,
  'Fuel (Jeep)': 660,
  Propane: 340,
  Groceries: 800,
  'Camping/dump': 300,
  'Park/permit': 20,
  Misc: 350,
};

export function money(n: number): string {
  return '$' + Math.round(n).toLocaleString();
}

export function driveTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  return `${m}m`;
}

export function emptyTrip(): TripData {
  return {
    meta: {},
    routeOutbound: [],
    routeHome: [],
    stops: [],
    schedule: [],
    budget: [],
    budgetExtras: [],
    checklists: [],
    reference: [],
    expenses: [],
    campLog: {},
    checkState: {},
  };
}
