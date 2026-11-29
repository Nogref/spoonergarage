import fs from 'fs';
import path from 'path';
import { format } from 'date-fns';
import { getOptions } from './options';
import { runReminderSweep } from './reminders';

// Runs the reminder sweep once a day, at or after the configured local time
// (App option `reminder_time`). If the App was off at that time, it catches up
// when it starts. The last-run date lives in /data so restarts don't double-send.

const DATA_DIR = process.env.SG_DATA_DIR || '/data';
const STATE_FILE = path.join(DATA_DIR, 'scheduler.json');

function readLastRun(): string | null {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')).lastRunDate ?? null;
  } catch {
    return null;
  }
}

function writeLastRun(date: string) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify({ lastRunDate: date, at: new Date().toISOString() }));
  } catch (e) {
    console.warn('[spooner-garage] could not save scheduler state:', (e as Error).message);
  }
}

function minutesOf(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return 9 * 60;
  return Math.min(23, Number(m[1])) * 60 + Math.min(59, Number(m[2]));
}

let running = false;

export async function tick(now = new Date()) {
  if (running) return;
  const today = format(now, 'yyyy-MM-dd');
  if (readLastRun() === today) return;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  if (nowMinutes < minutesOf(getOptions().reminder_time)) return;

  running = true;
  try {
    const r = await runReminderSweep();
    console.log(`[spooner-garage] reminder sweep: ${r.active} due item(s), ${r.sent} new, delivered to ${r.delivered} channel(s).`);
    writeLastRun(today);
  } catch (e) {
    console.error('[spooner-garage] reminder sweep failed:', e);
  } finally {
    running = false;
  }
}

let started = false;

export function startScheduler() {
  if (started) return;
  started = true;
  // First check shortly after boot, then every minute.
  setTimeout(() => void tick(), 30_000).unref?.();
  setInterval(() => void tick(), 60_000).unref?.();
  console.log(`[spooner-garage] reminders scheduled daily at ${getOptions().reminder_time} (${Intl.DateTimeFormat().resolvedOptions().timeZone}).`);
}
