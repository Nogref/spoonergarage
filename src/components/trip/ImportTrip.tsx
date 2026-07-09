'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, Loader2, CheckCircle2 } from 'lucide-react';
import { Modal, useModal } from '@/components/modal';

export function ImportTripButton({ tripId }: { tripId: string }) {
  const m = useModal();
  const router = useRouter();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true); setError(null); setResult(null);
    try {
      const res = await fetch(`/api/trips/${tripId}/import`, { method: 'POST', body: text });
      const d = await res.json();
      if (!res.ok) { setError(d.error || 'Import failed'); setBusy(false); return; }
      const c = d.counts || {};
      const parts = Object.entries(c).filter(([, n]) => (n as number) > 0).map(([k, n]) => `${n} ${k}`);
      setResult(d.total ? `Added ${parts.join(', ')}.` : 'Nothing new to add — everything in that snippet was already here.');
      setText('');
      router.refresh();
    } catch {
      setError('Import failed — check the JSON and try again.');
    }
    setBusy(false);
  }

  return (
    <>
      <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => { setResult(null); setError(null); m.setOpen(true); }}>
        <Download className="h-3.5 w-3.5" /> Import
      </button>
      <Modal open={m.open} onClose={m.onClose} title="Import into this trip">
        <p className="mb-2 text-xs text-slate-500">
          Paste a JSON snippet (camps, schedule, budget, packing, or reference). It merges in and skips anything already here, so it’s safe to paste more than once.
        </p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={10}
          placeholder='{ "stops": [ { "name": "…", "lat": 40.1, "lng": -105.5, "type": "boon", "tag": "…", "body": "…" } ] }'
          className="input font-mono text-xs"
        />
        {error && <p className="mt-2 text-sm text-over">{error}</p>}
        {result && <p className="mt-2 flex items-center gap-1.5 text-sm text-good"><CheckCircle2 className="h-4 w-4" /> {result}</p>}
        <button onClick={submit} disabled={busy || !text.trim()} className="btn-primary btn-lg mt-3 w-full">
          {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Importing…</> : 'Import'}
        </button>
      </Modal>
    </>
  );
}
