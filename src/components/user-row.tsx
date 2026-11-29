'use client';

import { useState, useTransition } from 'react';
import { Bell, BellOff, Send, Trash2, Loader2 } from 'lucide-react';
import { updateUserRole, updateUserNotify, removeUser, sendTestNotification } from '@/app/settings/actions';
import type { NotifyTarget } from '@/lib/ha';

type U = { id: string; name: string; username: string | null; role: string; wantsPush: boolean; notifyService: string | null; linked: boolean };

/** Phone picker + on/off + test button. Used for "your reminders" and in the admin family list. */
export function NotifyControls({ user, targets }: { user: U; targets: NotifyTarget[] | null }) {
  const [push, setPush] = useState(user.wantsPush);
  const [svc, setSvc] = useState(user.notifyService || '');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const known = targets?.some((t) => t.service === svc);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        onClick={() => { const v = !push; setPush(v); updateUserNotify(user.id, v, svc || null); }}
        className={`chip ${push ? 'bg-amber/15 text-amber' : 'bg-white/5 text-slate-500'}`}
        title={push ? 'Reminders on' : 'Reminders off'}
      >
        {push ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />} {push ? 'On' : 'Off'}
      </button>
      {targets === null ? (
        <span className="text-xs text-slate-500">Phone list unavailable outside Home Assistant</span>
      ) : (
        <select
          value={svc}
          onChange={(e) => { setSvc(e.target.value); setMsg(null); updateUserNotify(user.id, push, e.target.value || null); }}
          className="max-w-[16rem] rounded-lg border border-white/10 bg-ink-900 px-2.5 py-1.5 text-sm text-slate-200"
        >
          <option value="">No phone selected</option>
          {svc && !known && <option value={svc}>notify.{svc} (not found)</option>}
          {targets.map((t) => (
            <option key={t.service} value={t.service}>{t.label}</option>
          ))}
        </select>
      )}
      <button
        disabled={!svc || pending}
        onClick={() => start(async () => { const r = await sendTestNotification(user.id); setMsg({ ok: r.ok, text: r.message }); })}
        className="btn-ghost !px-2.5 !py-1.5 text-xs"
        title="Send a test notification"
      >
        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />} Test
      </button>
      {msg && <span className={`text-xs ${msg.ok ? 'text-good' : 'text-over'}`}>{msg.text}</span>}
    </div>
  );
}

export function UserRow({ user, isSelf, targets }: { user: U; isSelf: boolean; targets: NotifyTarget[] | null }) {
  const [role, setRole] = useState(user.role);

  return (
    <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="font-medium text-slate-100">
          {user.name}
          {isSelf && <span className="ml-2 text-xs text-slate-500">(you)</span>}
        </div>
        <div className="text-sm text-slate-500">
          {user.linked ? (user.username ? `@${user.username}` : 'Home Assistant user') : 'Imported — not signed in through Home Assistant yet'}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <NotifyControls user={user} targets={targets} />
        <select
          value={role}
          onChange={(e) => { setRole(e.target.value); updateUserRole(user.id, e.target.value); }}
          className="rounded-lg border border-white/10 bg-ink-900 px-2.5 py-1.5 text-sm text-slate-200"
        >
          <option value="ADMIN">Admin</option>
          <option value="FAMILY">Family</option>
          <option value="VIEWER">Viewer</option>
        </select>
        {!isSelf && (
          <button
            onClick={() => { if (confirm(`Remove ${user.name}? Their service history stays.`)) removeUser(user.id); }}
            className="btn-ghost !px-2 !py-1.5 text-slate-400 hover:text-over"
            title="Remove"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
