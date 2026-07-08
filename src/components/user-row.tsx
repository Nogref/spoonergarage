'use client';

import { useState } from 'react';
import { Mail, Bell, Trash2 } from 'lucide-react';
import { updateUserRole, updateUserPrefs, removeUser } from '@/app/settings/actions';

type U = { id: string; name: string; email: string; role: string; wantsEmail: boolean; wantsPush: boolean };

export function UserRow({ user, isSelf }: { user: U; isSelf: boolean }) {
  const [role, setRole] = useState(user.role);
  const [email, setEmail] = useState(user.wantsEmail);
  const [push, setPush] = useState(user.wantsPush);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <div className="font-medium text-slate-100">{user.name}{isSelf && <span className="ml-2 text-xs text-slate-500">(you)</span>}</div>
        <div className="text-sm text-slate-500">{user.email}</div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => { const v = !email; setEmail(v); updateUserPrefs(user.id, v, push); }}
          className={`chip ${email ? 'bg-amber/15 text-amber' : 'bg-white/5 text-slate-500'}`} title="Reminder emails">
          <Mail className="h-3.5 w-3.5" /> Email
        </button>
        <button
          onClick={() => { const v = !push; setPush(v); updateUserPrefs(user.id, email, v); }}
          className={`chip ${push ? 'bg-amber/15 text-amber' : 'bg-white/5 text-slate-500'}`} title="Push notifications">
          <Bell className="h-3.5 w-3.5" /> Push
        </button>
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
          <button onClick={() => { if (confirm(`Remove ${user.name}?`)) removeUser(user.id); }} className="btn-ghost !px-2 !py-1.5 text-slate-400 hover:text-over" title="Remove">
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
