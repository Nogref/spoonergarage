import { cn } from '@/lib/utils';
import { CheckCircle2, AlertTriangle, AlertOctagon, ParkingCircle } from 'lucide-react';
import type { VehicleState, DueState } from '@/lib/due';

type AnyState = VehicleState | DueState;

export const STATE_META: Record<AnyState, { label: string; text: string; dot: string; ring: string; bg: string; Icon: any }> = {
  good: { label: 'Good', text: 'text-good', dot: 'bg-good', ring: '#22C55E', bg: 'bg-good/10', Icon: CheckCircle2 },
  soon: { label: 'Due soon', text: 'text-soon', dot: 'bg-soon', ring: '#F59E0B', bg: 'bg-soon/10', Icon: AlertTriangle },
  overdue: { label: 'Overdue', text: 'text-over', dot: 'bg-over', ring: '#EF4444', bg: 'bg-over/10', Icon: AlertOctagon },
  stored: { label: 'In storage', text: 'text-stored', dot: 'bg-stored', ring: '#64748B', bg: 'bg-stored/10', Icon: ParkingCircle },
};

export function StatusPill({ state, className }: { state: AnyState; className?: string }) {
  const m = STATE_META[state];
  return (
    <span className={cn('chip', m.bg, m.text, className)}>
      <m.Icon className="h-3.5 w-3.5" />
      {m.label}
    </span>
  );
}

/** SVG progress ring, 0..1. Color follows state. */
export function ProgressRing({
  value,
  state,
  size = 64,
  stroke = 6,
  label,
  sublabel,
}: {
  value: number | null;
  state: AnyState;
  size?: number;
  stroke?: number;
  label?: string;
  sublabel?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = value === null ? 0 : Math.min(1, Math.max(0, value));
  const color = STATE_META[state].ring;
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        {label && <span className="text-sm font-bold text-slate-100">{label}</span>}
        {sublabel && <span className="mt-0.5 text-[10px] uppercase tracking-wide text-slate-500">{sublabel}</span>}
      </div>
    </div>
  );
}
