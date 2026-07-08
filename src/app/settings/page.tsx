import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { getCurrentUser, isAdmin } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export default async function Settings() {
  const user = await getCurrentUser();
  if (!isAdmin(user)) return <p className="text-slate-400">Admins only.</p>;
  const users = await prisma.user.findMany({ orderBy: { createdAt: 'asc' } });
  return (
    <div className="space-y-5">
      <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-200">
        <ArrowLeft className="h-4 w-4" /> Back
      </Link>
      <h1 className="text-2xl font-extrabold text-white">Settings</h1>
      <section className="card p-5">
        <h2 className="mb-3 font-semibold text-slate-200">Family members</h2>
        <div className="divide-y divide-white/5">
          {users.map((u) => (
            <div key={u.id} className="flex items-center justify-between py-2.5">
              <div><div className="font-medium text-slate-100">{u.name}</div><div className="text-sm text-slate-500">{u.email}</div></div>
              <span className="chip bg-white/5 text-slate-300">{u.role}</span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-500">New members are added automatically the first time they sign in with Pocket ID. Role management UI comes next.</p>
      </section>
      <section className="card p-5 text-sm text-slate-400">
        <h2 className="mb-2 font-semibold text-slate-200">Reminders</h2>
        Email (SMTP) and ntfy push are configured via environment variables and run on a nightly schedule. See the README.
      </section>
    </div>
  );
}
