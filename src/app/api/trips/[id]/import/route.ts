import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, canEdit } from '@/lib/auth';
import { parseTripData, mergeTripData, canUserSeeTrip } from '@/lib/trips';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!canEdit(user)) return NextResponse.json({ error: 'Not authorized' }, { status: 403 });
  const trip = await prisma.trip.findUnique({ where: { id: params.id } });
  if (!trip) return NextResponse.json({ error: 'Trip not found' }, { status: 404 });
  if (!canUserSeeTrip(user, trip)) return NextResponse.json({ error: 'Not authorized' }, { status: 403 });

  let incoming: any;
  try {
    const text = await req.text();
    incoming = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: 'That isn’t valid JSON. Paste the snippet exactly as given.' }, { status: 400 });
  }
  // Allow either a bare payload or one wrapped as { data: {...} }
  if (incoming && incoming.data && !incoming.stops && !incoming.schedule) incoming = incoming.data;

  const base = parseTripData(trip.data);
  const { data, counts } = mergeTripData(base, incoming);
  await prisma.trip.update({ where: { id: trip.id }, data: { data: JSON.stringify(data) } });

  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return NextResponse.json({ ok: true, counts, total });
}
