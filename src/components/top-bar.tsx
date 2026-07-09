import Link from 'next/link';
import { Wrench, LogOut, Settings, Car, Map } from 'lucide-react';
import { getCurrentUser, isAdmin, canSeeFleet, canSeeTrips, landingPath } from '@/lib/auth';

export async function TopBar() {
  const user = await getCurrentUser();
  const seeFleet = canSeeFleet(user);
  const seeTrips = canSeeTrips(user);
  const home = landingPath(user) || '/';
  return (
    <header className="app-topbar sticky top-0 z-30 border-b border-white/5 bg-ink-950/80 pb-3 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between">
        <div className="flex items-center gap-5">
          <Link href={home} className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber text-ink-950 shadow-glow">
              <Wrench className="h-5 w-5" strokeWidth={2.5} />
            </span>
            <span className="hidden text-lg font-extrabold tracking-tight text-white sm:inline">
              The Spooner <span className="text-amber">Garage</span>
            </span>
          </Link>
          <nav className="flex items-center gap-1">
            {seeFleet && (
              <Link href="/" className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-300 hover:bg-white/5 hover:text-white">
                <Car className="h-4 w-4" /> Fleet
              </Link>
            )}
            {seeTrips && (
              <Link href="/trips" className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-300 hover:bg-white/5 hover:text-white">
                <Map className="h-4 w-4" /> Trips
              </Link>
            )}
          </nav>
        </div>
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
