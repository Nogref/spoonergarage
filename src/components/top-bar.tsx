import Link from 'next/link';
import { Wrench, Settings } from 'lucide-react';
import { getCurrentUser } from '@/lib/auth';

// Home Assistant already shows its own header/sidebar around the panel, so this
// bar stays slim: brand (back to the fleet), who you are, and Settings.
export async function TopBar() {
  const user = await getCurrentUser();
  return (
    <header className="app-topbar sticky top-0 z-30 border-b border-white/5 bg-ink-950/80 pb-3 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber text-ink-950 shadow-glow">
            <Wrench className="h-5 w-5" strokeWidth={2.5} />
          </span>
          <span className="text-lg font-extrabold tracking-tight text-white">
            The Spooner <span className="text-amber">Garage</span>
          </span>
        </Link>
        {user && (
          <div className="flex items-center gap-2">
            <span className="hidden text-sm text-slate-400 sm:inline">{user.name}</span>
            <Link href="/settings" className="btn-ghost !px-2.5 !py-2" aria-label="Settings" title="Settings">
              <Settings className="h-4 w-4" />
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
