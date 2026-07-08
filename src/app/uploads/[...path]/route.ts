import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import { getCurrentUser } from '@/lib/auth';
import { resolveWithin } from '@/lib/uploads';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: { path: string[] } }) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse('Unauthorized', { status: 401 });

  const rel = (params.path || []).join('/');
  const abs = resolveWithin(rel);
  if (!abs) return new NextResponse('Bad path', { status: 400 });

  try {
    const data = await fs.readFile(abs);
    const ext = abs.split('.').pop()?.toLowerCase();
    const type =
      ext === 'pdf' ? 'application/pdf'
      : ext === 'png' ? 'image/png'
      : ext === 'webp' ? 'image/webp'
      : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg'
      : ext === 'heic' ? 'image/heic'
      : 'application/octet-stream';
    return new NextResponse(data, {
      headers: { 'Content-Type': type, 'Cache-Control': 'private, max-age=3600' },
    });
  } catch {
    return new NextResponse('Not found', { status: 404 });
  }
}
