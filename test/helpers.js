import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { createService } from '../src/devices/index.js';
import { AuthenticationError } from '../src/aquacell/api.js';
import { normalizeConfig } from '../src/config.js';

export const NOW = 1_800_000_000_000;

export const softener = (overrides = {}) => ({
  name: 'Kitchen',
  serial: 'AC000W1',
  brand: 'aquacell',
  saltLeftPercent: 60,
  saltRightPercent: 40,
  saltLeftDays: 50,
  saltRightDays: 30,
  daysLeft: 30,
  lidInPlace: true,
  wifiLevel: 'high',
  battery: 90,
  firmware: '1.0',
  lastUpdate: NOW - 3600_000,
  ...overrides,
});

export const config = normalizeConfig({ email: 'a@b.fr', password: 'pw' });

/** A service on the SDK's fake Gladys, with a scripted cloud client. */
export function setup({ answers = [[softener()]], clock = { now: NOW } } = {}) {
  const gladys = createFakeGladys();
  const queue = [...answers];
  const stats = { reads: 0 };
  const service = createService(gladys, {
    now: () => clock.now,
    createClient: () => ({
      async fetchSofteners() {
        stats.reads += 1;
        const next = queue.length > 1 ? queue.shift() : queue[0];
        if (next instanceof Error) {
          throw next;
        }
        return next;
      },
    }),
  });
  return { gladys, service, stats, clock };
}

export { AuthenticationError };
