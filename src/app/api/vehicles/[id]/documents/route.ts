import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, canEdit } from '@/lib/auth';
import { saveUpload, isAllowedType, MAX_BYTES, DOC_CATEGORIES } from '@/lib/uploads';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!canEdit(user)) return NextResponse.json({ error: 'Not authorized' }, { status: 403 });

  const vehicle = await prisma.vehicle.findUnique({ where: { id: params.id } });
  if (!vehicle) return NextResponse.json({ error: 'Vehicle not found' }, { status: 404 });

  const form = await req.formData();
  const file = form.get('file');
  const category = String(form.get('category') || 'other');
  const serviceLogId = (form.get('serviceLogId') as string) || null;

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: 'No file provided' }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'File too large (max 25MB)' }, { status: 413 });
  }
  if (!isAllowedType(file.type)) {
    return NextResponse.json({ error: `Unsupported file type: ${file.type || 'unknown'}` }, { status: 415 });
  }
  const cat = (DOC_CATEGORIES as readonly string[]).includes(category) ? category : 'other';

  const { storedPath, size } = await saveUpload(vehicle.id, file);
  const doc = await prisma.document.create({
    data: {
      vehicleId: vehicle.id,
      serviceLogId,
      category: cat,
      filename: file.name || 'upload',
      storedPath,
      mime: file.type,
      size,
      uploadedById: user!.id,
    },
  });
  return NextResponse.json({ ok: true, id: doc.id });
}
