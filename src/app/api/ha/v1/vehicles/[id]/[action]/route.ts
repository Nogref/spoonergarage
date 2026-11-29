import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { checkBearer, markApiContact } from '@/lib/integration';
import {
  MutationError,
  recordFuel,
  recordOdometer,
  recordService,
  setGeneratorHours,
  setStorageMode,
} from '@/lib/mutations';

export const dynamic = 'force-dynamic';

// Write actions used by the Home Assistant integration's actions
// (spooner_garage.log_odometer, log_service, log_fuel, set_generator_hours) and
// the storage-mode switch. Same rules as the web UI (see lib/mutations.ts).

const dateish = z
  .string()
  .trim()
  .refine((s) => !Number.isNaN(new Date(s).getTime()), 'not a date')
  .transform((s) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T12:00:00`) : new Date(s)));
const num = z.coerce.number().finite();

const schemas = {
  odometer: z.object({ miles: num.positive(), date: dateish.optional(), note: z.string().max(200).optional() }),
  service: z.object({
    item_id: z.string().optional(),
    item: z.string().max(120).optional(),
    description: z.string().max(300).optional(),
    odometer: num.positive().optional(),
    cost: num.nonnegative().optional(),
    vendor: z.string().max(120).optional(),
    date: dateish.optional(),
  }),
  fuel: z.object({
    gallons: num.positive(),
    total_cost: num.nonnegative().optional(),
    odometer: num.positive().optional(),
    date: dateish.optional(),
  }),
  'generator-hours': z.object({ hours: num.nonnegative() }),
  storage: z.object({ stored: z.boolean() }),
} as const;

type Action = keyof typeof schemas;

export async function POST(req: NextRequest, { params }: { params: { id: string; action: string } }) {
  if (!checkBearer(req.headers.get('authorization'))) {
    return NextResponse.json({ error: 'invalid token' }, { status: 401 });
  }
  markApiContact();

  const action = params.action as Action;
  const schema = schemas[action];
  if (!schema) return NextResponse.json({ error: `unknown action ${params.action}` }, { status: 404 });

  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') }, { status: 400 });
  }
  const body = parsed.data as any;
  const vehicleId = params.id;

  try {
    switch (action) {
      case 'odometer':
        await recordOdometer(vehicleId, body.miles, { date: body.date, note: body.note ?? 'from Home Assistant' });
        break;
      case 'service':
        await recordService(vehicleId, {
          serviceItemId: body.item_id,
          serviceItemName: body.item_id ? null : body.item,
          description: body.description,
          odometer: body.odometer,
          cost: body.cost,
          vendor: body.vendor,
          date: body.date,
        });
        break;
      case 'fuel':
        await recordFuel(vehicleId, { gallons: body.gallons, totalCost: body.total_cost, odometer: body.odometer, date: body.date });
        break;
      case 'generator-hours':
        await setGeneratorHours(vehicleId, body.hours);
        break;
      case 'storage':
        await setStorageMode(vehicleId, body.stored);
        break;
    }
  } catch (e) {
    if (e instanceof MutationError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }

  revalidatePath(`/vehicles/${vehicleId}`);
  revalidatePath('/');
  return NextResponse.json({ ok: true });
}
