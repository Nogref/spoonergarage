import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, canEdit } from '@/lib/auth';
import { saveUpload, isAllowedType, MAX_BYTES, resolveWithin } from '@/lib/uploads';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!canEdit(user)) return NextResponse.json({ error: 'Not authorized' }, { status: 403 });
  const vehicle = await prisma.vehicle.findUnique({ where: { id: params.id } });
  if (!vehicle) return NextResponse.json({ error: 'Vehicle not found' }, { status: 404 });

  const form = await req.formData();
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: 'No file provided' }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: 'Image too large (max 25MB)' }, { status: 413 });
  if (!isAllowedType(file.type) || !file.type.startsWith('image/')) return NextResponse.json({ error: 'Please choose an image' }, { status: 415 });

  const { storedPath } = await saveUpload(vehicle.id, file);
  // Remove the previous photo file if it was one we stored.
  if (vehicle.photoUrl?.startsWith('/uploads/')) {
    const old = resolveWithin(vehicle.photoUrl.replace('/uploads/', ''));
    if (old) await fs.unlink(old).catch(() => {});
  }
  await prisma.vehicle.update({ where: { id: vehicle.id }, data: { photoUrl: `/uploads/${storedPath}` } });
  return NextResponse.json({ ok: true, photoUrl: `/uploads/${storedPath}` });
}
