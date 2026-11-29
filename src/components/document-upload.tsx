'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Upload, Camera, Paperclip, Loader2 } from 'lucide-react';
import { Modal, useModal } from './modal';
import { withBase } from '@/lib/base-path';

const CATEGORIES: { value: string; label: string }[] = [
  { value: 'receipt', label: 'Receipt / invoice' },
  { value: 'manual', label: 'Manual / guide' },
  { value: 'registration', label: 'Registration' },
  { value: 'insurance', label: 'Insurance' },
  { value: 'inspection', label: 'Inspection' },
  { value: 'photo', label: 'Photo' },
  { value: 'other', label: 'Other' },
];

async function upload(vehicleId: string, file: File, category: string, serviceLogId?: string): Promise<string | null> {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('category', category);
  if (serviceLogId) fd.append('serviceLogId', serviceLogId);
  const res = await fetch(withBase(`/api/vehicles/${vehicleId}/documents/`), { method: 'POST', body: fd });
  if (res.ok) return null;
  const j = await res.json().catch(() => ({}));
  return j.error || `Upload failed (${res.status})`;
}

export function AddDocumentButton({ vehicleId }: { vehicleId: string }) {
  const m = useModal();
  const router = useRouter();
  const [category, setCategory] = useState('receipt');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError(null);
    for (const f of Array.from(files)) {
      const err = await upload(vehicleId, f, category);
      if (err) {
        setError(err);
        setBusy(false);
        return;
      }
    }
    setBusy(false);
    m.onClose();
    router.refresh();
  }

  return (
    <>
      <button className="btn-ghost" onClick={() => m.setOpen(true)}>
        <Upload className="h-4 w-4" /> Add document
      </button>
      <Modal open={m.open} onClose={m.onClose} title="Add a document">
        <label className="label">Category</label>
        <select className="input" value={category} onChange={(e) => setCategory(e.target.value)} disabled={busy}>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </select>

        <input ref={fileRef} type="file" accept="image/*,application/pdf" multiple hidden
          onChange={(e) => handleFiles(e.target.files)} />
        <input ref={camRef} type="file" accept="image/*" capture="environment" hidden
          onChange={(e) => handleFiles(e.target.files)} />

        <div className="mt-4 grid grid-cols-2 gap-3">
          <button className="btn-ghost btn-lg" onClick={() => fileRef.current?.click()} disabled={busy}>
            <Upload className="h-5 w-5" /> Choose file
          </button>
          <button className="btn-primary btn-lg" onClick={() => camRef.current?.click()} disabled={busy}>
            <Camera className="h-5 w-5" /> Take photo
          </button>
        </div>

        {busy && (
          <div className="mt-4 flex items-center gap-2 text-sm text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" /> Uploading…
          </div>
        )}
        {error && <p className="mt-3 text-sm text-over">{error}</p>}
        <p className="mt-3 text-xs text-slate-500">Images or PDFs up to 25MB. On a phone, “Take photo” opens the camera.</p>
      </Modal>
    </>
  );
}

export function AttachReceiptButton({ vehicleId, serviceLogId }: { vehicleId: string; serviceLogId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  async function handle(files: FileList | null) {
    if (!files || !files[0]) return;
    setBusy(true);
    const err = await upload(vehicleId, files[0], 'receipt', serviceLogId);
    setBusy(false);
    if (!err) router.refresh();
    else alert(err);
  }

  return (
    <>
      <input ref={ref} type="file" accept="image/*,application/pdf" hidden onChange={(e) => handle(e.target.files)} />
      <button
        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-white/5 hover:text-slate-200"
        onClick={() => ref.current?.click()}
        disabled={busy}
        title="Attach a receipt to this service"
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Paperclip className="h-3.5 w-3.5" />} Attach
      </button>
    </>
  );
}
