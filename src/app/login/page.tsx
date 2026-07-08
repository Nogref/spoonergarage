import { Wrench } from 'lucide-react';

export default function LoginPage({ searchParams }: { searchParams: { error?: string } }) {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-sm flex-col items-center justify-center text-center">
      <span className="mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-amber text-ink-950 shadow-glow">
        <Wrench className="h-8 w-8" strokeWidth={2.5} />
      </span>
      <h1 className="text-2xl font-extrabold text-white">The Spooner Garage</h1>
      <p className="mt-1 text-sm text-slate-400">Sign in to manage the fleet.</p>
      {searchParams.error && (
        <p className="mt-3 text-sm text-over">Sign-in failed ({searchParams.error}). Please try again.</p>
      )}
      <a href="/api/auth/login" className="btn-primary btn-lg mt-6 w-full">Sign in with Pocket ID</a>
    </div>
  );
}
