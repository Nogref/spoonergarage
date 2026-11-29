'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, Loader2 } from 'lucide-react';
import { withBase } from '@/lib/base-path';

export function VehiclePhotoButton({ vehicleId, hasPhoto }: { vehicleId: string; hasPhoto: boolean }) {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function handle(files: FileList | null) {
    if (!files || !files[0]) return;
    setBusy(true);
    const fd = new FormData();
    fd.append('file', files[0]);
    const res = await fetch(withBase(`/api/vehicles/${vehicleId}/photo/`), { method: 'POST', body: fd });
    setBusy(false);
    if (res.ok) router.refresh();
    else {
      const j = await res.json().catch(() => ({}));
      alert(j.error || 'Upload failed');
    }
  }

  return (
    <>
      <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => handle(e.target.files)} />
      <button
        onClick={() => ref.current?.click()}
        disabled={busy}
        className="btn-ghost !bg-black/50 !px-2.5 !py-2 backdrop-blur"
        title={hasPhoto ? 'Change photo' : 'Add photo'}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
      </button>
    </>
  );
}
