/**
 * Manual / cron-driven reminder sweep.
 * Usage:  npm run reminders   (or  tsx scripts/reminders.ts)
 * Sends email (SMTP) + ntfy push for any newly due/overdue items, de-duplicated.
 */
import { runReminderSweep } from '../src/lib/reminders';
import { prisma } from '../src/lib/prisma';

runReminderSweep()
  .then((r) => {
    console.log(`Reminder sweep: ${r.active} active due item(s), sent ${r.sent} new notice(s).`);
  })
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
