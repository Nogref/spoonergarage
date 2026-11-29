import { NextRequest, NextResponse } from 'next/server';
import { checkBearer, markApiContact } from '@/lib/integration';
import { buildHaState } from '@/lib/ha-state';

export const dynamic = 'force-dynamic';

// Polled by the Home Assistant integration.
export async function GET(req: NextRequest) {
  if (!checkBearer(req.headers.get('authorization'))) {
    return NextResponse.json({ error: 'invalid token' }, { status: 401 });
  }
  markApiContact();
  return NextResponse.json(await buildHaState());
}
