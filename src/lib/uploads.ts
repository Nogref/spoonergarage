import path from 'path';
import fs from 'fs/promises';

export const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';

export { DOC_CATEGORIES, CATEGORY_LABELS } from './doc-constants';
export type { DocCategory } from './doc-constants';

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']);
export const MAX_BYTES = 25 * 1024 * 1024; // 25MB

export function isAllowedType(mime: string) {
  return ALLOWED.has(mime);
}

export function safeName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80);
}

/** Resolve a stored relative path to an absolute path, guarding against traversal. */
export function resolveWithin(relPath: string): string | null {
  const base = path.resolve(UPLOAD_DIR);
  const abs = path.resolve(base, relPath);
  if (abs !== base && !abs.startsWith(base + path.sep)) return null;
  return abs;
}

export async function saveUpload(vehicleId: string, file: File): Promise<{ storedPath: string; size: number }> {
  const dir = path.resolve(UPLOAD_DIR, vehicleId);
  await fs.mkdir(dir, { recursive: true });
  const rand = Math.random().toString(36).slice(2, 10);
  const fname = `${Date.now()}-${rand}-${safeName(file.name || 'upload')}`;
  const abs = path.join(dir, fname);
  const buf = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(abs, buf);
  return { storedPath: `${vehicleId}/${fname}`, size: buf.length };
}
