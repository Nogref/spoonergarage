import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import archiver from 'archiver';
import { PassThrough } from 'stream';
import { getCurrentUser, isAdmin } from '@/lib/auth';
import { UPLOAD_DIR } from '@/lib/uploads';

export const dynamic = 'force-dynamic';

function dbFilePath(): string | null {
  const url = process.env.DATABASE_URL || '';
  if (!url.startsWith('file:')) return null;
  const raw = url.slice('file:'.length);
  const candidates: string[] = [];
  if (path.isAbsolute(raw)) {
    candidates.push(raw);
  } else {
    const clean = raw.replace(/^\.\//, '');
    // Prisma resolves relative file: URLs against the schema dir (prisma/), but
    // production uses an absolute path. Try the likely locations.
    candidates.push(path.resolve(process.cwd(), clean));
    candidates.push(path.resolve(process.cwd(), 'prisma', clean));
  }
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return candidates[0] || null;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!isAdmin(user)) return new NextResponse('Admins only', { status: 403 });

  const archive = archiver('zip', { zlib: { level: 9 } });
  const stream = new PassThrough();
  archive.on('error', (e) => stream.destroy(e));
  archive.pipe(stream);

  // Database file
  const db = dbFilePath();
  if (db && fs.existsSync(db)) archive.file(db, { name: 'database/spooner.db' });

  // Uploaded documents & photos
  const up = path.resolve(UPLOAD_DIR);
  if (fs.existsSync(up)) archive.directory(up, 'uploads');

  // A tiny manifest
  archive.append(
    JSON.stringify({ app: 'The Spooner Garage', exportedBy: user!.email, note: 'Restore by placing database/spooner.db and uploads/ back into their mounted folders.' }, null, 2),
    { name: 'backup-info.json' },
  );

  archive.finalize();

  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(stream as any, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="spooner-garage-backup-${stamp}.zip"`,
      'Cache-Control': 'no-store',
    },
  });
}
