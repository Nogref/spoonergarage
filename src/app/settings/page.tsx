import Link from 'next/link';
import { ArrowLeft, Bell, Download, Users, Plug } from 'lucide-react';
import { getCurrentUser, isAdmin } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { UserRow, NotifyControls } from '@/components/user-row';
import { ImportBackup, TokenField, RunRemindersButton } from '@/components/settings-tools';
import { getSelfInfo, listNotifyServices, underSupervisor } from '@/lib/ha';
import { APP_PORT, getApiToken, integrationStatus, lastApiContact } from '@/lib/integration';
import { getOptions } from '@/lib/options';
import { withBase } from '@/lib/base-path';
import { fmtDate } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export default async function Settings() {
  const user = (await getCurrentUser())!;
  const admin = isAdmin(user);
  const me = await prisma.user.findUnique({ where: { id: user.id } });
  const targets = await listNotifyServices();
  const opts = getOptions();
  const toRow = (u: NonNullable<typeof me>) => ({
    id: u.id, name: u.name, username: u.username, role: u.role, wantsPush: u.wantsPush, notifyService: u.notifyService, linked: !!u.haUserId,
  });

  return (
    <div className="space-y-5">
      <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-200">
        <ArrowLeft className="h-4 w-4" /> Back
      </Link>
      <h1 className="text-2xl font-extrabold text-white">Settings</h1>

      <section className="card p-5">
        <h2 className="mb-1 flex items-center gap-2 font-semibold text-slate-200"><Bell className="h-4 w-4 text-amber" /> Your reminders</h2>
        <p className="mb-3 text-sm text-slate-400">
          Pick the phone that should get Garage reminders. Phones show up here once the Home Assistant Companion app is set up on them.
          The daily check runs at <b>{opts.reminder_time}</b>.
        </p>
        {me && <NotifyControls user={toRow(me)} targets={targets} />}
      </section>

      {admin && <AdminSections userId={user.id} targets={targets} />}
    </div>
  );
}

async function AdminSections({ userId, targets }: { userId: string; targets: Awaited<ReturnType<typeof listNotifyServices>> }) {
  // Home Assistant users first, then anyone imported from the old app who hasn't signed in yet.
  const users = (await prisma.user.findMany({ orderBy: { createdAt: 'asc' } })).sort(
    (a, b) => Number(!a.haUserId) - Number(!b.haUserId),
  );
  const integ = integrationStatus();
  const contact = lastApiContact();
  const info = await getSelfInfo();
  const supervised = underSupervisor();
  const opts = getOptions();

  return (
    <>
      <section className="card p-5">
        <h2 className="mb-1 flex items-center gap-2 font-semibold text-slate-200"><Users className="h-4 w-4 text-amber" /> Family members</h2>
        <p className="mb-3 text-xs text-slate-500">
          Everyone with a Home Assistant login who opens the Garage shows up here. Home Assistant admins are always Garage admins.
        </p>
        <div className="divide-y divide-white/5">
          {users.map((u) => (
            <UserRow
              key={u.id}
              user={{ id: u.id, name: u.name, username: u.username, role: u.role, wantsPush: u.wantsPush, notifyService: u.notifyService, linked: !!u.haUserId }}
              isSelf={u.id === userId}
              targets={targets}
            />
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Roles: <b>Admin</b> manages everything · <b>Family</b> can log service, update mileage, upload · <b>Viewer</b> is read-only.
          The last admin can’t be removed.
        </p>
        <div className="mt-4 border-t border-white/5 pt-4">
          <RunRemindersButton />
        </div>
      </section>

      <section className="card p-5">
        <h2 className="mb-1 flex items-center gap-2 font-semibold text-slate-200"><Plug className="h-4 w-4 text-amber" /> Home Assistant integration</h2>
        <p className="mb-3 text-sm text-slate-400">
          The companion integration turns each vehicle into a Home Assistant device with sensors, a due-date calendar, and actions for automations.
        </p>
        <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-slate-500">Bundled version</dt><dd className="text-slate-200">{integ.bundled ?? '—'}</dd>
          <dt className="text-slate-500">Installed in /config</dt>
          <dd className="text-slate-200">
            {integ.installed ?? (opts.install_integration ? 'not yet' : 'auto-install is off')}
            {integ.installed && integ.bundled && integ.installed !== integ.bundled && <span className="ml-2 text-soon">restart Home Assistant to update</span>}
          </dd>
          <dt className="text-slate-500">Last contact</dt>
          <dd className="text-slate-200">{contact ? `${fmtDate(contact)} ${contact.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}` : 'not since the App started'}</dd>
        </dl>
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-slate-400 hover:text-slate-200">Manual setup details</summary>
          <p className="mb-2 mt-2 text-xs text-slate-500">
            Normally Home Assistant finds the Garage by itself (Settings → Devices &amp; services → <i>Discovered</i>). If not, add the
            Spooner Garage integration by hand with these:
          </p>
          <dl className="mb-2 grid grid-cols-[auto,1fr] gap-x-4 gap-y-1.5">
            <dt className="text-slate-500">Host</dt><dd><code className="text-slate-300">{info?.hostname ?? (supervised ? 'unknown' : 'localhost')}</code></dd>
            <dt className="text-slate-500">Port</dt><dd><code className="text-slate-300">{APP_PORT}</code></dd>
            <dt className="text-slate-500">Token</dt><dd><TokenField token={getApiToken()} /></dd>
          </dl>
        </details>
      </section>

      <section className="card p-5">
        <h2 className="mb-1 flex items-center gap-2 font-semibold text-slate-200"><Download className="h-4 w-4 text-amber" /> Backup &amp; import</h2>
        <p className="mb-3 text-sm text-slate-400">
          Home Assistant backups already include all Garage data (database, photos, documents). You can also download a zip yourself, or
          import one, for example the backup from the old standalone Spooner Garage (its Settings → Backup).
        </p>
        <div className="flex flex-wrap items-start gap-3">
          <a href={withBase('/api/backup/')} className="btn-primary"><Download className="h-4 w-4" /> Download backup (.zip)</a>
          <ImportBackup />
        </div>
      </section>
    </>
  );
}
