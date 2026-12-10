// -----------------------------------------------------------------------------
// Device type: SOFTENER (one per softener of the account).
// Read-only sensors refreshed from the cloud: salt level and autonomy of each
// side of the twin tank, WiFi quality and battery of the i-Lid.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';

export const DEVICE_TYPE = 'softener';

// Feature keys, kept in one place so discovery and polling always agree.
export const FEATURE = {
  SALT_LEFT: 'salt-left-percent',
  SALT_RIGHT: 'salt-right-percent',
  DAYS_LEFT_SIDE: 'salt-left-days',
  DAYS_RIGHT_SIDE: 'salt-right-days',
  AUTONOMY: 'autonomy-days',
  WIFI: 'wifi-quality',
  BATTERY: 'battery',
};

// The cloud only says "high", "medium" or "low": mapped on a 0-100 quality.
const WIFI_QUALITY = { high: 100, medium: 60, low: 30 };

const percentSensor = (ids, key, name) => ({
  name,
  external_id: ids.feature(key),
  category: DEVICE_FEATURE_CATEGORIES.LEVEL_SENSOR,
  type: DEVICE_FEATURE_TYPES.LEVEL_SENSOR.LIQUID_LEVEL_PERCENT,
  unit: DEVICE_FEATURE_UNITS.PERCENT,
  min: 0,
  max: 100,
  read_only: true,
  has_feedback: false,
  keep_history: true,
});

const daysSensor = (ids, key, name) => ({
  name,
  external_id: ids.feature(key),
  category: DEVICE_FEATURE_CATEGORIES.DURATION,
  type: DEVICE_FEATURE_TYPES.DURATION.INTEGER,
  unit: DEVICE_FEATURE_UNITS.DAYS,
  min: 0,
  max: 3650,
  read_only: true,
  has_feedback: false,
  keep_history: true,
});

/** External ids of a softener: `serial` is the cloud's device serial (dsn). */
export const softenerIds = (gladys, serial) => gladys.externalIds(DEVICE_TYPE, serial);

/** The discovery payload of one softener. */
export function buildDevice(gladys, softener) {
  const ids = softenerIds(gladys, softener.serial);
  return {
    name: softener.name,
    external_id: ids.device,
    // Gladys polls once a minute; the user's own interval is applied by the
    // poller (createPoller), see src/devices/index.js.
    should_poll: true,
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
    features: [
      percentSensor(ids, FEATURE.SALT_LEFT, 'Salt level (left)'),
      percentSensor(ids, FEATURE.SALT_RIGHT, 'Salt level (right)'),
      daysSensor(ids, FEATURE.DAYS_LEFT_SIDE, 'Salt autonomy (left)'),
      daysSensor(ids, FEATURE.DAYS_RIGHT_SIDE, 'Salt autonomy (right)'),
      daysSensor(ids, FEATURE.AUTONOMY, 'Remaining autonomy'),
      {
        name: 'WiFi quality',
        external_id: ids.feature(FEATURE.WIFI),
        category: DEVICE_FEATURE_CATEGORIES.SIGNAL,
        type: DEVICE_FEATURE_TYPES.SIGNAL.QUALITY,
        unit: DEVICE_FEATURE_UNITS.PERCENT,
        min: 0,
        max: 100,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
      {
        name: 'Battery',
        external_id: ids.feature(FEATURE.BATTERY),
        category: DEVICE_FEATURE_CATEGORIES.BATTERY,
        type: DEVICE_FEATURE_TYPES.BATTERY.INTEGER,
        unit: DEVICE_FEATURE_UNITS.PERCENT,
        min: 0,
        max: 100,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
    ],
  };
}

/** The states to publish for one softener (unknown values are left out). */
export function buildStates(gladys, softener) {
  const ids = softenerIds(gladys, softener.serial);
  const values = [
    [FEATURE.SALT_LEFT, softener.saltLeftPercent],
    [FEATURE.SALT_RIGHT, softener.saltRightPercent],
    [FEATURE.DAYS_LEFT_SIDE, softener.saltLeftDays],
    [FEATURE.DAYS_RIGHT_SIDE, softener.saltRightDays],
    [FEATURE.AUTONOMY, softener.daysLeft],
    [FEATURE.WIFI, WIFI_QUALITY[softener.wifiLevel]],
    [FEATURE.BATTERY, softener.battery],
  ];
  return values
    .filter(([, state]) => Number.isFinite(state))
    .map(([key, state]) => ({ device_feature_external_id: ids.feature(key), state }));
}
