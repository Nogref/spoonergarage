import { prisma } from './prisma';

export interface FuelFill {
  id: string;
  date: Date;
  odometer: number | null;
  gallons: number;
  totalCost: number | null;
  mpg: number | null;
  ppg: number | null; // price per gallon
}

export interface VehicleCosts {
  fills: FuelFill[];
  avgMpg: number | null;
  bestMpg: number | null;
  lifetimeSpend: number;
  yearSpend: number;
  fuelSpend: number;
  serviceSpend: number;
  milesTracked: number | null;
  costPerMile: number | null;
}

export async function getVehicleCosts(vehicleId: string): Promise<VehicleCosts> {
  const [fuel, services, odo] = await Promise.all([
    prisma.fuelLog.findMany({ where: { vehicleId }, orderBy: [{ date: 'asc' }, { odometer: 'asc' }] }),
    prisma.serviceLog.findMany({ where: { vehicleId }, select: { date: true, cost: true, odometer: true } }),
    prisma.odometerReading.findMany({ where: { vehicleId }, select: { miles: true } }),
  ]);

  // MPG between consecutive fills that both have odometer readings.
  const fills: FuelFill[] = fuel.map((f, i) => {
    let mpg: number | null = null;
    const prev = fuel[i - 1];
    if (i > 0 && f.odometer != null && prev?.odometer != null && f.gallons > 0) {
      const miles = f.odometer - prev.odometer;
      if (miles > 0) mpg = Math.round((miles / f.gallons) * 10) / 10;
    }
    const ppg = f.totalCost != null && f.gallons > 0 ? Math.round((f.totalCost / f.gallons) * 100) / 100 : null;
    return { id: f.id, date: f.date, odometer: f.odometer, gallons: f.gallons, totalCost: f.totalCost, mpg, ppg };
  });

  const mpgs = fills.map((f) => f.mpg).filter((m): m is number => m != null && m > 0);
  const avgMpg = mpgs.length ? Math.round((mpgs.reduce((a, b) => a + b, 0) / mpgs.length) * 10) / 10 : null;
  const bestMpg = mpgs.length ? Math.max(...mpgs) : null;

  const fuelSpend = fuel.reduce((s, f) => s + (f.totalCost || 0), 0);
  const serviceSpend = services.reduce((s, r) => s + (r.cost || 0), 0);
  const lifetimeSpend = fuelSpend + serviceSpend;

  const year = new Date().getFullYear();
  const yearSpend =
    fuel.filter((f) => f.date.getFullYear() === year).reduce((s, f) => s + (f.totalCost || 0), 0) +
    services.filter((r) => r.date.getFullYear() === year).reduce((s, r) => s + (r.cost || 0), 0);

  // Miles tracked = range across every odometer we know about.
  const allOdo = [
    ...odo.map((o) => o.miles),
    ...fuel.map((f) => f.odometer).filter((n): n is number => n != null),
    ...services.map((r) => r.odometer).filter((n): n is number => n != null),
  ];
  const milesTracked = allOdo.length >= 2 ? Math.max(...allOdo) - Math.min(...allOdo) : null;
  const costPerMile = milesTracked && milesTracked > 0 ? Math.round((lifetimeSpend / milesTracked) * 100) / 100 : null;

  return { fills: fills.reverse(), avgMpg, bestMpg, lifetimeSpend, yearSpend, fuelSpend, serviceSpend, milesTracked, costPerMile };
}
