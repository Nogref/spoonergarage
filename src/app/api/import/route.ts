import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { pipeline } from 'stream/promises';
import { Readable } from 'stream';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { getCurrentUser, isAdmin } from '@/lib/auth';
import { restartSelf, underSupervisor } from '@/lib/ha';

export const dynamic = 'force-dynamic';

const run = promisify(execFile);
const DATA_DIR = process.env.SG_DATA_DIR || '/data';
const PENDING_IMPORT = path.join(DATA_DIR, 'pending-import.zip');

// Upload a backup zip from the old standalone Spooner Garage (Settings → Backup).
// It's staged to /data/pending-import.zip and the App restarts; the entrypoint
// swaps the data in before the server starts (see docker-entrypoint.sh).
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!isAdmin(user)) return NextResponse.json({ error: 'Admins only' }, { status: 403 });
  if (!req.body) return NextResponse.json({ error: 'No file received' }, { status: 400 });

  const part = `${PENDING_IMPORT}.part`;
  try {
    await pipeline(Readable.fromWeb(req.body as any), fs.createWriteStream(part));
    const fd = fs.openSync(part, 'r');
    const sig = Buffer.alloc(4);
    fs.readSync(fd, sig, 0, 4, 0);
    fs.closeSync(fd);
    if (sig.toString('hex') !== '504b0304') throw new Error('That file isn’t a .zip.');

    const { stdout } = await run('unzip', ['-Z1', part], { maxBuffer: 32 * 1024 * 1024 });
    const entries = stdout.split('\n').map((s) => s.trim());
    if (!entries.includes('database/spooner.db')) {
      throw new Error('That zip doesn’t look like a Spooner Garage backup (no database/spooner.db inside).');
    }
    fs.renameSync(part, PENDING_IMPORT);
    const uploads = entries.filter((e) => e.startsWith('uploads/') && !e.endsWith('/')).length;

    let restarting = false;
    if (underSupervisor()) {
      // Give the response a moment to reach the browser first.
      setTimeout(() => void restartSelf(), 1500);
      restarting = true;
    }
    return NextResponse.json({ ok: true, uploads, restarting });
  } catch (e) {
    fs.rmSync(part, { force: true });
    return NextResponse.json({ error: (e as Error).message || 'Import failed' }, { status: 400 });
  }
}
