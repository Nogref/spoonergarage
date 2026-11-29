import fs from 'fs';

// App options as set on the App's Configuration tab in Home Assistant.
// The Supervisor writes them to /data/options.json; outside HA, defaults/env apply.
export interface AppOptions {
  reminder_time: string; // "HH:MM", local time
  soon_miles: number;
  soon_days: number;
  soon_hours: number;
  persistent_notifications: boolean;
  install_integration: boolean;
}

const OPTIONS_FILE = process.env.SG_OPTIONS_FILE || '/data/options.json';

const DEFAULTS: AppOptions = {
  reminder_time: process.env.REMINDER_TIME || '09:00',
  soon_miles: Number(process.env.REMINDER_SOON_MILES ?? 500),
  soon_days: Number(process.env.REMINDER_SOON_DAYS ?? 30),
  soon_hours: Number(process.env.REMINDER_SOON_HOURS ?? 25),
  persistent_notifications: true,
  install_integration: true,
};

let cached: { at: number; value: AppOptions } | null = null;

export function getOptions(): AppOptions {
  if (cached && Date.now() - cached.at < 30_000) return cached.value;
  let value = { ...DEFAULTS };
  try {
    const raw = JSON.parse(fs.readFileSync(OPTIONS_FILE, 'utf8'));
    value = { ...value, ...raw };
  } catch {
    // not running under the Supervisor (or no options yet) — defaults are fine
  }
  cached = { at: Date.now(), value };
  return value;
}
