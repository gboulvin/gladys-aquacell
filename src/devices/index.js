// -----------------------------------------------------------------------------
// Device registry and cloud refresh.
//
// One cloud call returns every softener of the account, so the refresh is
// shared: a poll of any softener refreshes (and publishes) all of them, and the
// polls that follow inside the user's refresh interval are skipped.
//
// The service also detects the events the scenes can react to (low salt, lid
// removed, softener offline) and fires them with `publishSceneEvent`, once per
// TRANSITION and never per poll.
// -----------------------------------------------------------------------------

import { DEVICE_POLL_FREQUENCIES, createLogger } from '@gladysassistant/integration-sdk';
import { AuthenticationError, createAquacellClient } from '../aquacell/api.js';
import { hasCredentials } from '../config.js';
import { DEVICE_TYPE, buildDevice, buildStates, softenerIds } from './softener.js';

const logger = createLogger({ name: 'aquacell' });

// Scene trigger keys, as declared in the manifest `scene_triggers` field. Keys
// are forever: scenes store them.
export const LOW_SALT_TRIGGER = 'low_salt';
export const LID_REMOVED_TRIGGER = 'lid_removed';
export const SOFTENER_OFFLINE_TRIGGER = 'softener_offline';
export const SCENE_TRIGGER_KEYS = [LOW_SALT_TRIGGER, LID_REMOVED_TRIGGER, SOFTENER_OFFLINE_TRIGGER];

// A softener that has not reported for this long is considered offline.
export const OFFLINE_AFTER_MS = 48 * 3600 * 1000;

// Gladys' poll ticks drift by a few milliseconds: a read due within the next
// half-minute runs now, so a 900 s interval does not slip to 960 s.
const POLL_TOLERANCE_MS = DEVICE_POLL_FREQUENCIES.EVERY_MINUTES / 2;

const NOT_CONFIGURED = {
  en: 'Enter your AquaCell email and password in the configuration.',
  fr: "Renseignez l'e-mail et le mot de passe AquaCell dans la configuration.",
  de: 'Geben Sie E-Mail und Passwort von AquaCell in der Konfiguration ein.',
  es: 'Introduzca el correo y la contraseña de AquaCell en la configuración.',
};
const AUTH_FAILED = {
  en: 'AquaCell refused the email or password.',
  fr: "AquaCell a refusé l'e-mail ou le mot de passe.",
  de: 'AquaCell hat E-Mail oder Passwort abgelehnt.',
  es: 'AquaCell rechazó el correo o la contraseña.',
};
const CLOUD_FAILED = {
  en: 'The AquaCell cloud is unreachable, retrying at the next refresh.',
  fr: 'Le cloud AquaCell est injoignable, nouvel essai au prochain rafraîchissement.',
  de: 'Die AquaCell-Cloud ist nicht erreichbar, neuer Versuch beim nächsten Abruf.',
  es: 'La nube de AquaCell no responde, se reintentará en la próxima actualización.',
};

/**
 * Create the service shared by the handlers of index.js.
 * `createClient` and `now` are injectable for the tests.
 */
export function createService(
  gladys,
  { createClient = createAquacellClient, now = Date.now } = {},
) {
  let client = null;
  let clientKey = null;
  let softeners = [];
  let lastRefresh = null;
  let inFlight = null;
  // Previous alert flags per softener serial, to fire on transitions only.
  const previousFlags = new Map();

  function clientFor(config) {
    const key = `${config.brand}\n${config.email}\n${config.password}`;
    if (!client || key !== clientKey) {
      client = createClient({
        email: config.email,
        password: config.password,
        brand: config.brand,
      });
      clientKey = key;
      lastRefresh = null;
    }
    return client;
  }

  async function reportStatus(config, error) {
    let status;
    if (!hasCredentials(config)) {
      status = { connected: false, message: NOT_CONFIGURED };
    } else if (error instanceof AuthenticationError) {
      status = { connected: false, message: AUTH_FAILED };
    } else if (error) {
      status = { connected: false, message: CLOUD_FAILED };
    } else {
      status = { connected: true };
    }
    await gladys.setConnectionStatus(status.connected, status.message).catch(() => {});
  }

  async function detectEvents(config, list) {
    for (const softener of list) {
      const flags = {
        low: softener.daysLeft <= config.low_salt_days,
        lidOut: !softener.lidInPlace,
        offline: softener.lastUpdate !== null && now() - softener.lastUpdate > OFFLINE_AFTER_MS,
      };
      const before = previousFlags.get(softener.serial);
      previousFlags.set(softener.serial, flags);
      // The first observation only seeds the flags: a restart must not replay
      // an alert the scenes already received.
      if (!before) {
        continue;
      }
      const data = {
        device: softenerIds(gladys, softener.serial).device,
        name: softener.name,
        days_left: softener.daysLeft,
        salt_left_percent: softener.saltLeftPercent,
        salt_right_percent: softener.saltRightPercent,
      };
      if (flags.low && !before.low) {
        await gladys.publishSceneEvent(LOW_SALT_TRIGGER, data);
      }
      if (flags.lidOut && !before.lidOut) {
        await gladys.publishSceneEvent(LID_REMOVED_TRIGGER, data);
      }
      if (flags.offline && !before.offline) {
        await gladys.publishSceneEvent(SOFTENER_OFFLINE_TRIGGER, {
          ...data,
          hours_since_update: Math.floor((now() - softener.lastUpdate) / 3600000),
        });
      }
    }
  }

  async function doRefresh(config) {
    if (!hasCredentials(config)) {
      await reportStatus(config);
      throw new Error('AquaCell credentials are not configured');
    }
    try {
      const list = await clientFor(config).fetchSofteners();
      softeners = list;
      lastRefresh = now();
      await reportStatus(config);
      const states = list.flatMap((softener) => buildStates(gladys, softener));
      if (states.length > 0) {
        await gladys.publishStates(states);
      }
      await detectEvents(config, list);
      return list;
    } catch (error) {
      logger.error(`AquaCell refresh failed: ${error.message}`);
      await reportStatus(config, error);
      throw error;
    }
  }

  return {
    /** Read the cloud now (concurrent callers share one request). */
    refresh(config) {
      inFlight ??= doRefresh(config).finally(() => {
        inFlight = null;
      });
      return inFlight;
    },

    /** The softeners of the last successful read. */
    get softeners() {
      return softeners;
    },

    /** The discovery payload of the account (reads the cloud). */
    async discover(config) {
      const list = await this.refresh(config);
      return list.map((softener) => buildDevice(gladys, softener));
    },

    /**
     * `onPoll` dispatcher: one shared read per refresh interval
     * (`poll_frequency`, in seconds). Resolves `true` when the cloud was read.
     */
    async poll(config) {
      if (
        lastRefresh !== null &&
        now() - lastRefresh < config.poll_frequency * 1000 - POLL_TOLERANCE_MS
      ) {
        return false;
      }
      await this.refresh(config);
      return true;
    },

    /** Forget the session (credentials changed). */
    reset() {
      client = null;
      clientKey = null;
      lastRefresh = null;
    },
  };
}

export { DEVICE_TYPE };
