import { PrismaClient } from '@prisma/client';
import { subDays, subMonths } from 'date-fns';
import { CO_UT_AZ_TRIP } from '../src/lib/trip-seed';

const prisma = new PrismaClient();
const now = new Date();

type ItemSeed = {
  type: string;
  category?: string;
  intervalMiles?: number | null;
  intervalMonths?: number | null;
  intervalHours?: number | null;
  // how far "into" the interval we are, to create a desired status
  lastDoneMiles?: number | null;
  lastDoneHours?: number | null;
  lastDoneMonthsAgo?: number;
};

async function addVehicle(v: {
  name: string;
  year?: number;
  make?: string;
  model?: string;
  trim?: string;
  color?: string;
  status?: string;
  avgMilesPerYear?: number;
  currentMiles?: number | null;
  sortOrder: number;
  items: ItemSeed[];
  stored?: boolean;
  isRv?: boolean;
  generatorHours?: number;
  winterizeMonth?: number;
  dewinterizeMonth?: number;
}) {
  const vehicle = await prisma.vehicle.create({
    data: {
      name: v.name,
      year: v.year,
      make: v.make,
      model: v.model,
      trim: v.trim,
      color: v.color,
      status: v.status ?? 'active',
      avgMilesPerYear: v.avgMilesPerYear ?? 6000,
      isRv: v.isRv ?? false,
      generatorHours: v.generatorHours ?? null,
      winterizeMonth: v.winterizeMonth ?? null,
      dewinterizeMonth: v.dewinterizeMonth ?? null,
      sortOrder: v.sortOrder,
    },
  });

  if (v.currentMiles != null) {
    await prisma.odometerReading.create({
      data: { vehicleId: vehicle.id, miles: v.currentMiles, readingDate: subDays(now, 20), source: 'manual' },
    });
  }

  let i = 0;
  for (const it of v.items) {
    await prisma.serviceItem.create({
      data: {
        vehicleId: vehicle.id,
        type: it.type,
        category: it.category ?? 'maintenance',
        intervalMiles: it.intervalMiles ?? null,
        intervalMonths: it.intervalMonths ?? null,
        intervalHours: it.intervalHours ?? null,
        lastDoneMiles: it.lastDoneMiles ?? null,
        lastDoneHours: it.lastDoneHours ?? null,
        lastDoneDate: it.lastDoneMonthsAgo != null ? subMonths(now, it.lastDoneMonthsAgo) : null,
        sortOrder: i++,
      },
    });
  }

  if (v.stored) {
    await prisma.storagePeriod.create({
      data: {
        vehicleId: vehicle.id,
        startDate: subMonths(now, 2),
        prepChecklist: JSON.stringify([
          { label: 'Battery on tender / disconnected', done: true },
          { label: 'Fuel stabilizer added, tank full', done: true },
          { label: 'Tires inflated / on jack stands', done: false },
          { label: 'Cover on', done: true },
          { label: 'Rodent deterrent placed', done: false },
        ]),
        wakeChecklist: JSON.stringify([
          { label: 'Check tire pressure & age', done: false },
          { label: 'Inspect fluids & belts', done: false },
          { label: 'Test brakes', done: false },
          { label: 'Short test drive', done: false },
        ]),
      },
    });
  }

  return vehicle;
}

async function main() {
  // Clean slate (dev seed)
  await prisma.reminder.deleteMany();
  await prisma.document.deleteMany();
  await prisma.serviceLog.deleteMany();
  await prisma.fuelLog.deleteMany();
  await prisma.tire.deleteMany();
  await prisma.compliance.deleteMany();
  await prisma.storagePeriod.deleteMany();
  await prisma.serviceItem.deleteMany();
  await prisma.odometerReading.deleteMany();
  await prisma.vehicle.deleteMany();

  await prisma.user.upsert({
    where: { email: 'admin@spooner.local' },
    update: {},
    create: { email: 'admin@spooner.local', name: 'Spooner Admin', role: 'ADMIN' },
  });

  // 2016 GMC Acadia Denali — daily-ish driver, oil OVERDUE by miles.
  await addVehicle({
    name: 'Acadia Denali', year: 2016, make: 'GMC', model: 'Acadia', trim: 'Denali', color: 'White',
    avgMilesPerYear: 11000, currentMiles: 98850, sortOrder: 1,
    items: [
      { type: 'Oil change', intervalMiles: 7500, intervalMonths: 12, lastDoneMiles: 91000, lastDoneMonthsAgo: 10 },
      { type: 'Tire rotation', category: 'tires', intervalMiles: 7500, lastDoneMiles: 94000 },
      { type: 'Engine air filter', intervalMiles: 30000, intervalMonths: 36, lastDoneMiles: 80000, lastDoneMonthsAgo: 30 },
    ],
  });

  // 2022 Corvette Stingray C8 — low miles, oil DUE SOON by time.
  await addVehicle({
    name: 'Corvette Stingray', year: 2022, make: 'Chevrolet', model: 'Corvette', trim: 'Stingray C8', color: 'Torch Red',
    avgMilesPerYear: 2500, currentMiles: 6400, sortOrder: 2,
    items: [
      { type: 'Oil change', intervalMiles: 7500, intervalMonths: 12, lastDoneMiles: 4200, lastDoneMonthsAgo: 11 },
      { type: 'Tire rotation', category: 'tires', intervalMiles: 7500, lastDoneMiles: 4200 },
      { type: 'Brake fluid', intervalMonths: 24, lastDoneMonthsAgo: 12 },
    ],
  });

  // 2017 Winnebago Sunstar LX 30T — IN STORAGE, generator + oil.
  await addVehicle({
    name: 'Winnebago Sunstar', year: 2017, make: 'Winnebago', model: 'Sunstar LX', trim: '30T', color: 'Silver',
    status: 'in_storage', stored: true, avgMilesPerYear: 3000, currentMiles: 41200, sortOrder: 3,
    isRv: true, generatorHours: 428, winterizeMonth: 10, dewinterizeMonth: 4,
    items: [
      { type: 'Oil change', intervalMiles: 5000, intervalMonths: 12, lastDoneMiles: 39800, lastDoneMonthsAgo: 8 },
      { type: 'Generator oil (Onan)', category: 'rv', intervalHours: 150, intervalMonths: 12, lastDoneHours: 290, lastDoneMonthsAgo: 13 }, // overdue: 138 hrs run since, and 13mo
      { type: 'Fresh water tank sanitize', category: 'rv', intervalMonths: 6, lastDoneMonthsAgo: 7 }, // due
      { type: 'Roof & seals inspection', category: 'rv', intervalMonths: 6, lastDoneMonthsAgo: 4 },
      { type: 'Chassis lube', intervalMiles: 6000, intervalMonths: 12, lastDoneMiles: 38000, lastDoneMonthsAgo: 9 },
    ],
  });

  // 1965 Cadillac DeVille — classic, IN STORAGE, time-based.
  await addVehicle({
    name: 'Cadillac DeVille', year: 1965, make: 'Cadillac', model: 'DeVille', color: 'Black',
    status: 'in_storage', stored: true, avgMilesPerYear: 400, currentMiles: 78500, sortOrder: 4,
    winterizeMonth: 11, dewinterizeMonth: 4,
    items: [
      { type: 'Oil change', intervalMiles: 3000, intervalMonths: 12, lastDoneMiles: 78200, lastDoneMonthsAgo: 7 },
      { type: 'Grease / lube', intervalMonths: 12, lastDoneMonthsAgo: 7 },
    ],
  });

  // 2006 Jeep Grand Cherokee — oil DUE SOON.
  await addVehicle({
    name: 'Grand Cherokee', year: 2006, make: 'Jeep', model: 'Grand Cherokee', color: 'Green',
    avgMilesPerYear: 5000, currentMiles: 152300, sortOrder: 5,
    items: [
      { type: 'Oil change', intervalMiles: 4000, intervalMonths: 6, lastDoneMiles: 148700, lastDoneMonthsAgo: 5 },
      { type: 'Tire rotation', category: 'tires', intervalMiles: 6000, lastDoneMiles: 149000 },
    ],
  });

  // 2010 Jeep Wrangler JK — GOOD.
  await addVehicle({
    name: 'Wrangler', year: 2010, make: 'Jeep', model: 'Wrangler', trim: 'JK', color: 'Orange',
    avgMilesPerYear: 4000, currentMiles: 88100, sortOrder: 6,
    items: [
      { type: 'Oil change', intervalMiles: 4000, intervalMonths: 6, lastDoneMiles: 87200, lastDoneMonthsAgo: 1 },
      { type: 'Tire rotation', category: 'tires', intervalMiles: 6000, lastDoneMiles: 87200 },
    ],
  });

  // ---- Trip: import the CO/UT/AZ loop, linked to the RV + Jeep ----
  await prisma.trip.deleteMany();
  const rv = await prisma.vehicle.findFirst({ where: { name: 'Winnebago Sunstar' } });
  const jeep = await prisma.vehicle.findFirst({ where: { name: 'Wrangler' } });
  await prisma.trip.create({
    data: {
      name: 'Colorado / Utah / Arizona Loop',
      subtitle: 'Boondocking loop · Sunstar 30T + Wrangler',
      status: 'planning',
      startText: '~Aug 18, 2026',
      durationText: '~2 months',
      vehicleIds: JSON.stringify([rv?.id, jeep?.id].filter(Boolean)),
      data: JSON.stringify(CO_UT_AZ_TRIP),
      sortOrder: 1,
    },
  });

  const count = await prisma.vehicle.count();
  console.log(`Seeded ${count} vehicles + 1 trip.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
