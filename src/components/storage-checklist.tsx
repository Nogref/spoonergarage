'use client';

import { CheckCircle2, Circle } from 'lucide-react';
import { toggleChecklistItem } from '@/app/vehicles/[id]/actions';

export function StorageChecklist({
  vehicleId, storageId, which, title, items,
}: {
  vehicleId: string;
  storageId: string;
  which: 'prep' | 'wake';
  title: string;
  items: { label: string; done: boolean }[];
}) {
  return (
    <div>
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</div>
      <div className="space-y-1">
        {items.map((it, i) => (
          <button
            key={i}
            onClick={() => toggleChecklistItem(vehicleId, storageId, which, i)}
            className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-white/5"
          >
            {it.done ? <CheckCircle2 className="h-5 w-5 text-good" /> : <Circle className="h-5 w-5 text-slate-600" />}
            <span className={it.done ? 'text-slate-500 line-through' : 'text-slate-200'}>{it.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
