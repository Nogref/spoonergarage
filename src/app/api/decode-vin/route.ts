import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser, canEdit } from '@/lib/auth';
import { decodeVin } from '@/lib/vin';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!canEdit(user)) return NextResponse.json({ error: 'Not authorized' }, { status: 403 });
  const vin = req.nextUrl.searchParams.get('vin') || '';
  const result = await decodeVin(vin);
  return NextResponse.json(result);
}
