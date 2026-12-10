import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, hasCredentials, DEFAULT_CONFIG } from '../src/config.js';

test('normalizeConfig returns the defaults and empty credentials with no argument', () => {
  assert.deepEqual(normalizeConfig(), { ...DEFAULT_CONFIG, email: '', password: '' });
  assert.equal(hasCredentials(normalizeConfig()), false);
});

test('normalizeConfig keeps user values and trims the email', () => {
  const config = normalizeConfig({ email: ' a@b.fr ', password: 'x', brand: 'harvey' });
  assert.equal(config.email, 'a@b.fr');
  assert.equal(config.brand, 'harvey');
  assert.equal(hasCredentials(config), true);
});

test('normalizeConfig coerces numeric strings and rejects unknown brands', () => {
  const config = normalizeConfig({ poll_frequency: '600', low_salt_days: '7', brand: 'other' });
  assert.equal(config.poll_frequency, 600);
  assert.equal(config.low_salt_days, 7);
  assert.equal(config.brand, 'aquacell');
});

test('normalizeConfig falls back on the default for a non-numeric value', () => {
  assert.equal(normalizeConfig({ poll_frequency: 'abc' }).poll_frequency, 900);
});
