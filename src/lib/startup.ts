import { announce, getApiToken, getInstanceId, installIntegration } from './integration';
import { startScheduler } from './scheduler';
import { underSupervisor } from './ha';

// Runs once when the server boots (via src/instrumentation.ts).
export async function startup() {
  getApiToken();
  getInstanceId();
  startScheduler();

  if (!underSupervisor()) {
    console.log('[spooner-garage] not running under the Home Assistant Supervisor; skipping integration setup.');
    return;
  }
  try {
    await installIntegration();
  } catch (e) {
    console.error('[spooner-garage] could not install the companion integration:', e);
  }
  // Discovery can fail briefly while Home Assistant itself is starting; retry a few times.
  for (let attempt = 1; attempt <= 5; attempt++) {
    if (await announce()) {
      console.log('[spooner-garage] announced to Home Assistant (discovery).');
      return;
    }
    await new Promise((r) => setTimeout(r, attempt * 15_000));
  }
  console.warn('[spooner-garage] could not announce to Home Assistant; add the integration manually (Settings in the Garage shows the details).');
}
