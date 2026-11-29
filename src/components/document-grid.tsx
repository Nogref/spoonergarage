'use client';

import { FileText, ImageIcon, Trash2 } from 'lucide-react';
import { deleteDocument } from '@/app/vehicles/[id]/actions';
import { CATEGORY_LABELS } from '@/lib/doc-constants';
import { withBase } from '@/lib/base-path';

type Doc = {
  id: string;
  category: string;
  filename: string;
  storedPath: string;
  mime: string;
};

export function DocumentGrid({ vehicleId, docs, canEdit }: { vehicleId: string; docs: Doc[]; canEdit: boolean }) {
  if (docs.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        No documents yet. Use “Add document” for registration, insurance, manuals and photos — or attach a receipt to a
        service in the history below.
      </p>
    );
  }

  const groups = new Map<string, Doc[]>();
  for (const d of docs) {
    if (!groups.has(d.category)) groups.set(d.category, []);
    groups.get(d.category)!.push(d);
  }
  const order = ['receipt', 'registration', 'insurance', 'inspection', 'manual', 'photo', 'other'];
  const cats = [...groups.keys()].sort((a, b) => order.indexOf(a) - order.indexOf(b));

  return (
    <div className="space-y-5">
      {cats.map((cat) => (
        <div key={cat}>
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            {CATEGORY_LABELS[cat] || cat}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {groups.get(cat)!.map((d) => {
              const isImg = d.mime.startsWith('image/');
              const href = withBase(`/uploads/${d.storedPath}`);
              return (
                <div key={d.id} className="group relative overflow-hidden rounded-xl border border-white/5 bg-ink-900">
                  <a href={href} target="_blank" rel="noreferrer" className="block">
                    {isImg ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={href} alt={d.filename} className="h-28 w-full object-cover" />
                    ) : (
                      <div className="flex h-28 w-full items-center justify-center bg-ink-800">
                        <FileText className="h-8 w-8 text-slate-500" />
                      </div>
                    )}
                    <div className="flex items-center gap-1.5 px-2.5 py-2">
                      {isImg ? <ImageIcon className="h-3.5 w-3.5 shrink-0 text-slate-500" /> : <FileText className="h-3.5 w-3.5 shrink-0 text-slate-500" />}
                      <span className="truncate text-xs text-slate-300">{d.filename}</span>
                    </div>
                  </a>
                  {canEdit && (
                    <button
                      onClick={() => {
                        if (confirm(`Delete “${d.filename}”?`)) deleteDocument(vehicleId, d.id);
                      }}
                      className="absolute right-1.5 top-1.5 rounded-lg bg-black/60 p-1.5 text-slate-300 opacity-0 transition group-hover:opacity-100 hover:text-over"
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
