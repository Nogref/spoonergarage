/**
 * Manual / cron-driven reminder sweep.
 * Usage:  npm run reminders   (or  tsx scripts/reminders.ts)
 * Sends Home Assistant notifications for any newly due/overdue items, de-duplicated.
 * (Inside the App this runs automatically every day; see src/lib/scheduler.ts.)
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
