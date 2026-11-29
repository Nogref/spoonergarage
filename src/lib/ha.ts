// Talking to Home Assistant from inside the App.
//
// The Supervisor gives every App a SUPERVISOR_TOKEN. With `hassio_api: true` it
// unlocks the Supervisor API (http://supervisor/...), and with `homeassistant_api: true`
// it unlocks Home Assistant Core's REST API through http://supervisor/core/api/...
// Outside Home Assistant (local dev) every call here is a no-op that returns null/false.

const SUPERVISOR_URL = (process.env.SUPERVISOR_URL || 'http://supervisor').replace(/\/$/, '');

export function underSupervisor(): boolean {
  return !!process.env.SUPERVISOR_TOKEN;
}

async function call(path: string, init: RequestInit = {}): Promise<Response | null> {
  if (!underSupervisor()) return null;
  try {
    return await fetch(`${SUPERVISOR_URL}${path}`, {
      ...init,
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${process.env.SUPERVISOR_TOKEN}`,
        'Content-Type': 'application/json',
        ...(init.headers || {}),
      },
      signal: init.signal ?? AbortSignal.timeout(15_000),
    });
  } catch (e) {
    console.warn(`[spooner-garage] Home Assistant call ${path} failed:`, (e as Error).message);
    return null;
  }
}

export interface SelfInfo {
  slug: string;
  hostname: string;
  version: string;
  ingress_entry: string | null;
  ingress_url: string | null;
  ip_address: string | null;
}

let selfInfoCache: SelfInfo | null = null;

/** This App's own details from the Supervisor (slug, hostname, ingress path...). */
export async function getSelfInfo(): Promise<SelfInfo | null> {
  if (selfInfoCache) return selfInfoCache;
  // /apps is the current name; /addons is the older alias. Try both.
  for (const path of ['/apps/self/info', '/addons/self/info']) {
    const res = await call(path);
    if (res?.ok) {
      const body = await res.json().catch(() => null);
      const d = body?.data;
      if (d?.slug) {
        selfInfoCache = {
          slug: d.slug,
          hostname: d.hostname,
          version: d.version,
          ingress_entry: d.ingress_entry ?? null,
          ingress_url: d.ingress_url ?? null,
          ip_address: d.ip_address ?? null,
        };
        return selfInfoCache;
      }
    }
  }
  return null;
}

/** URL of the Garage panel inside Home Assistant (relative to the HA origin), for notification taps. */
export async function getPanelPath(): Promise<string> {
  const info = await getSelfInfo();
  return info?.slug ? `/${info.slug}` : '/';
}

/** Call a Home Assistant action, e.g. callService('notify', 'mobile_app_pixel', {...}). */
export async function callService(domain: string, service: string, data: Record<string, unknown>): Promise<boolean> {
  const res = await call(`/core/api/services/${encodeURIComponent(domain)}/${encodeURIComponent(service)}`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (res && !res.ok) {
    console.warn(`[spooner-garage] ${domain}.${service} returned ${res.status}: ${await res.text().catch(() => '')}`);
  }
  return !!res?.ok;
}

export async function fireEvent(eventType: string, data: Record<string, unknown>): Promise<boolean> {
  const res = await call(`/core/api/events/${encodeURIComponent(eventType)}`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return !!res?.ok;
}

export async function persistentNotification(notificationId: string, title: string, message: string): Promise<boolean> {
  return callService('persistent_notification', 'create', { notification_id: notificationId, title, message });
}

export interface NotifyTarget {
  service: string; // e.g. "mobile_app_ryans_iphone"
  label: string;
}

/** The notify.* actions available in Home Assistant (phones from the Companion app, etc.). */
export async function listNotifyServices(): Promise<NotifyTarget[] | null> {
  const res = await call('/core/api/services');
  if (!res?.ok) return null;
  const domains = (await res.json().catch(() => [])) as { domain: string; services: Record<string, { name?: string }> }[];
  const notify = domains.find((d) => d.domain === 'notify');
  if (!notify) return [];
  return Object.entries(notify.services)
    .filter(([svc]) => !['send_message', 'persistent_notification'].includes(svc))
    .map(([svc, meta]) => ({ service: svc, label: prettyNotifyName(svc, meta?.name) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

function prettyNotifyName(service: string, name?: string): string {
  if (name && !/^send a notification/i.test(name)) return name;
  if (service.startsWith('mobile_app_')) {
    const device = service.slice('mobile_app_'.length).replace(/_/g, ' ');
    return `${device.replace(/\b\w/g, (c) => c.toUpperCase())} (Companion app)`;
  }
  return service.replace(/_/g, ' ');
}

/** Ask the Supervisor to restart this App (used after an import). */
export async function restartSelf(): Promise<boolean> {
  for (const path of ['/apps/self/restart', '/addons/self/restart']) {
    const res = await call(path, { method: 'POST' });
    if (res?.ok) return true;
  }
  return false;
}

/** Announce this App to Home Assistant so the companion integration shows up as "Discovered". */
export async function sendDiscovery(config: Record<string, unknown>): Promise<boolean> {
  const res = await call('/discovery', {
    method: 'POST',
    body: JSON.stringify({ service: 'spooner_garage', config }),
  });
  if (res && !res.ok) {
    console.warn(`[spooner-garage] discovery returned ${res.status}: ${await res.text().catch(() => '')}`);
  }
  return !!res?.ok;
}
