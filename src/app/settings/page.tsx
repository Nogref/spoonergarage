import Link from 'next/link';
import { ArrowLeft, Download, Users } from 'lucide-react';
import { getCurrentUser, isAdmin } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { UserRow } from '@/components/user-row';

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
        <h2 className="mb-1 flex items-center gap-2 font-semibold text-slate-200"><Users className="h-4 w-4 text-amber" /> Family members</h2>
        <p className="mb-3 text-xs text-slate-500">Set each person's role and how they get reminders. New members are added automatically the first time they sign in with Pocket ID.</p>
        <div className="divide-y divide-white/5">
          {users.map((u) => (
            <UserRow key={u.id} user={{ id: u.id, name: u.name, email: u.email, role: u.role, canFleet: u.canFleet, canTrips: u.canTrips, wantsEmail: u.wantsEmail, wantsPush: u.wantsPush }} isSelf={u.id === user!.id} />
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-500">Roles: <b>Admin</b> manages everything · <b>Family</b> can log service, update mileage, upload · <b>Viewer</b> is read-only. The <b>Fleet</b>/<b>Trips</b> chips control which sections each person can even see (e.g. give someone Trips only). Admins always see both. The last admin can't be removed.</p>
      </section>

      <section className="card p-5">
        <h2 className="mb-1 flex items-center gap-2 font-semibold text-slate-200"><Download className="h-4 w-4 text-amber" /> Backup</h2>
        <p className="mb-3 text-sm text-slate-400">Download a single zip containing the database and every uploaded document/photo. Keep it somewhere safe — it's your full copy of everything in the app.</p>
        <a href="/api/backup" className="btn-primary"><Download className="h-4 w-4" /> Download backup (.zip)</a>
        <p className="mt-3 text-xs text-slate-500">To restore, stop the container and drop <code>database/spooner.db</code> and the <code>uploads/</code> folder back into their mounted locations.</p>
      </section>

      <section className="card p-5 text-sm text-slate-400">
        <h2 className="mb-2 font-semibold text-slate-200">Reminders</h2>
        Email (SMTP) and ntfy push are configured via environment variables and run on a nightly schedule. Per-person on/off is set above. See the README.
      </section>
    </div>
  );
}
