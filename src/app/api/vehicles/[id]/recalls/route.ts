import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { getRecalls } from '@/lib/recalls';

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Not authorized' }, { status: 403 });
  const v = await prisma.vehicle.findUnique({ where: { id: params.id }, select: { make: true, model: true, year: true } });
  if (!v) return NextResponse.json({ error: 'Vehicle not found' }, { status: 404 });
  const result = await getRecalls(v.make, v.model, v.year);
  return NextResponse.json(result);
}
