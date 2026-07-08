import Link from 'next/link';
import { Wrench, LogOut, Settings } from 'lucide-react';
import { getCurrentUser, isAdmin } from '@/lib/auth';

export async function TopBar() {
  const user = await getCurrentUser();
  return (
    <header className="sticky top-0 z-30 border-b border-white/5 bg-ink-950/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber text-ink-950 shadow-glow">
            <Wrench className="h-5 w-5" strokeWidth={2.5} />
          </span>
          <span className="text-lg font-extrabold tracking-tight text-white">
            The Spooner <span className="text-amber">Garage</span>
          </span>
        </Link>
        <div className="flex items-center gap-2">
          {user && (
            <span className="hidden text-sm text-slate-400 sm:inline">
              {user.name}
            </span>
          )}
          {isAdmin(user) && (
            <Link href="/settings" className="btn-ghost !px-2.5 !py-2" aria-label="Settings">
              <Settings className="h-4 w-4" />
            </Link>
          )}
          <a href="/api/auth/logout" className="btn-ghost !px-2.5 !py-2" aria-label="Sign out">
            <LogOut className="h-4 w-4" />
          </a>
        </div>
      </div>
    </header>
  );
}
