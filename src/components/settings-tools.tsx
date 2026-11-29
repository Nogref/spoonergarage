'use client';

import { useRef, useState, useTransition } from 'react';
import { Upload, Loader2, Eye, EyeOff, RefreshCw, BellRing, Copy, Check } from 'lucide-react';
import { withBase } from '@/lib/base-path';
import { rotateIntegrationToken, runRemindersNow } from '@/app/settings/actions';

export function ImportBackup() {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function handle(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    if (!confirm(`Replace ALL Garage data with the contents of ${file.name}?\n\nThe current data is kept as a ".previous" copy in the App's /data folder.`)) {
      if (ref.current) ref.current.value = '';
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(withBase('/api/import/'), { method: 'POST', body: file, headers: { 'Content-Type': 'application/zip' } });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMsg({ ok: false, text: j.error || `Import failed (${res.status})` });
      } else if (j.restarting) {
        setMsg({ ok: true, text: `Backup received (${j.uploads} file${j.uploads === 1 ? '' : 's'}). The Garage is restarting to load it. This page reloads in about 20 seconds.` });
        setTimeout(() => window.location.reload(), 20_000);
      } else {
        setMsg({ ok: true, text: 'Backup staged. Restart the App to load it.' });
      }
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = '';
    }
  }

  return (
    <div className="space-y-2">
      <input ref={ref} type="file" accept=".zip,application/zip" hidden onChange={(e) => handle(e.target.files)} />
      <button onClick={() => ref.current?.click()} disabled={busy} className="btn-ghost">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Import backup (.zip)
      </button>
      {msg && <p className={`text-sm ${msg.ok ? 'text-good' : 'text-over'}`}>{msg.text}</p>}
    </div>
  );
}

export function TokenField({ token }: { token: string }) {
  const [show, setShow] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <code className="max-w-full overflow-x-auto rounded-lg bg-ink-900 px-2.5 py-1.5 text-xs text-slate-300">
          {show ? token : '•'.repeat(24)}
        </code>
        <button onClick={() => setShow(!show)} className="btn-ghost !px-2 !py-1.5" title={show ? 'Hide' : 'Show'}>
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
        <button
          onClick={() => { void navigator.clipboard?.writeText(token); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
          className="btn-ghost !px-2 !py-1.5"
          title="Copy"
        >
          {copied ? <Check className="h-4 w-4 text-good" /> : <Copy className="h-4 w-4" />}
        </button>
        <button
          disabled={pending}
          onClick={() => {
            if (!confirm('Issue a new token? The old one stops working right away.')) return;
            start(async () => setMsg((await rotateIntegrationToken()).message));
          }}
          className="btn-ghost !px-2.5 !py-1.5 text-xs"
        >
          {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} New token
        </button>
      </div>
      {msg && <p className="text-xs text-slate-400">{msg}</p>}
    </div>
  );
}

export function RunRemindersButton() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button disabled={pending} onClick={() => start(async () => setMsg((await runRemindersNow()).message))} className="btn-ghost">
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />} Check for reminders now
      </button>
      {msg && <span className="text-sm text-slate-400">{msg}</span>}
    </div>
  );
}
