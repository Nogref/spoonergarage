import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getSelfInfo, persistentNotification, sendDiscovery, underSupervisor } from './ha';
import { getOptions } from './options';

// Everything that ties the App to its companion Home Assistant integration:
//  - an API token + instance id the integration uses to talk to us
//  - copying the integration into /config/custom_components (kept version-matched)
//  - announcing ourselves via Supervisor discovery so HA shows "Discovered: Spooner Garage"

const DATA_DIR = process.env.SG_DATA_DIR || '/data';
const TOKEN_FILE = path.join(DATA_DIR, 'ha_api_token');
const INSTANCE_FILE = path.join(DATA_DIR, 'instance_id');
const INTEGRATION_SRC = process.env.SG_INTEGRATION_SRC || '/app/integration/spooner_garage';
const HA_CONFIG_DIR = process.env.SG_HA_CONFIG_DIR || '/homeassistant';
export const APP_PORT = Number(process.env.PORT || 3000);

function readOrCreate(file: string, make: () => string): string {
  try {
    const v = fs.readFileSync(file, 'utf8').trim();
    if (v) return v;
  } catch {
    /* create below */
  }
  const v = make();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, v, { mode: 0o600 });
  return v;
}

export function getApiToken(): string {
  return readOrCreate(TOKEN_FILE, () => crypto.randomBytes(32).toString('hex'));
}

export function rotateApiToken(): string {
  const v = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(TOKEN_FILE, v, { mode: 0o600 });
  return v;
}

export function getInstanceId(): string {
  return readOrCreate(INSTANCE_FILE, () => crypto.randomUUID());
}

/** Constant-time check of an `Authorization: Bearer <token>` header. */
export function checkBearer(header: string | null): boolean {
  const m = /^Bearer\s+(.+)$/i.exec(header || '');
  if (!m) return false;
  const given = Buffer.from(m[1].trim());
  const expected = Buffer.from(getApiToken());
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

// The integration polls us; remember when, so Settings can show it's connected.
const g = globalThis as unknown as { __sgLastApiContact?: number };
export function markApiContact() {
  g.__sgLastApiContact = Date.now();
}
export function lastApiContact(): Date | null {
  return g.__sgLastApiContact ? new Date(g.__sgLastApiContact) : null;
}

function readManifestVersion(dir: string): string | null {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')).version ?? null;
  } catch {
    return null;
  }
}

function readBuildStamp(dir: string): string | null {
  try {
    return fs.readFileSync(path.join(dir, '.sg_build'), 'utf8').trim();
  } catch {
    return null;
  }
}

export function integrationStatus(): { bundled: string | null; installed: string | null; path: string } {
  const dest = path.join(HA_CONFIG_DIR, 'custom_components', 'spooner_garage');
  return { bundled: readManifestVersion(INTEGRATION_SRC), installed: readManifestVersion(dest), path: dest };
}

/**
 * Copy the bundled integration into Home Assistant's config folder if it's missing
 * or different from what this App version ships. Returns true if files changed
 * (Home Assistant needs a restart to load them).
 */
export async function installIntegration(): Promise<boolean> {
  if (!getOptions().install_integration) return false;
  if (!fs.existsSync(INTEGRATION_SRC) || !fs.existsSync(HA_CONFIG_DIR)) return false;
  const dest = path.join(HA_CONFIG_DIR, 'custom_components', 'spooner_garage');
  const srcStamp = readBuildStamp(INTEGRATION_SRC);
  const destStamp = readBuildStamp(dest);
  const srcVersion = readManifestVersion(INTEGRATION_SRC);
  const destVersion = readManifestVersion(dest);
  if (fs.existsSync(dest) && srcStamp && srcStamp === destStamp) return false;

  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(INTEGRATION_SRC, dest, { recursive: true });
  console.log(`[spooner-garage] installed integration ${srcVersion} into ${dest} (was ${destVersion ?? 'not installed'}).`);

  const fresh = !destVersion;
  await persistentNotification(
    'spooner_garage_integration',
    fresh ? 'Spooner Garage: restart Home Assistant' : 'Spooner Garage updated: restart Home Assistant',
    fresh
      ? 'The Spooner Garage App installed its Home Assistant integration. **Restart Home Assistant** (Settings → System → ⋮ → Restart), then add it from Settings → Devices & services, where it will show as *Discovered*.'
      : `The Spooner Garage integration was updated to ${srcVersion}. **Restart Home Assistant** to load the new version.`,
  );
  return true;
}

/** Tell Home Assistant how to reach us; the integration's config flow picks this up. */
export async function announce(): Promise<boolean> {
  if (!underSupervisor()) return false;
  const info = await getSelfInfo();
  if (!info?.hostname) return false;
  return sendDiscovery({
    host: info.hostname,
    port: APP_PORT,
    token: getApiToken(),
    instance_id: getInstanceId(),
  });
}
