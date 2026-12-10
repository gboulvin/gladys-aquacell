// -----------------------------------------------------------------------------
// Integration configuration, filled in by the user in Gladys from the
// `config_schema` of `gladys-assistant-integration.json`. This module only
// provides the defaults and normalizes the received object, so the rest of the
// code never has to deal with `undefined`.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest (checked by test/manifest.test.js).
export const DEFAULT_CONFIG = {
  brand: 'aquacell', // 'aquacell' | 'harvey' (same cloud, other login pool)
  // Seconds between two cloud reads. The softeners report a few times a day:
  // polling faster only costs requests. Gladys polls once a minute and slower
  // intervals are applied by skipping polls (see createPoller).
  poll_frequency: 900,
  // Remaining autonomy (days) under which the `low_salt` trigger fires.
  low_salt_days: 14,
};

const BRANDS = ['aquacell', 'harvey'];

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const numberOr = (value, fallback) => {
    const n = Number(value ?? fallback);
    return Number.isFinite(n) ? n : fallback;
  };
  return {
    ...DEFAULT_CONFIG,
    email: typeof raw.email === 'string' ? raw.email.trim() : '',
    password: typeof raw.password === 'string' ? raw.password : '',
    brand: BRANDS.includes(raw.brand) ? raw.brand : DEFAULT_CONFIG.brand,
    poll_frequency: numberOr(raw.poll_frequency, DEFAULT_CONFIG.poll_frequency),
    low_salt_days: numberOr(raw.low_salt_days, DEFAULT_CONFIG.low_salt_days),
  };
}

/** True when the account can be queried. */
export function hasCredentials(config) {
  return Boolean(config.email && config.password);
}
