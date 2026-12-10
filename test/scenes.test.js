import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  LID_REMOVED_TRIGGER,
  LOW_SALT_TRIGGER,
  OFFLINE_AFTER_MS,
  SOFTENER_OFFLINE_TRIGGER,
} from '../src/devices/index.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { NOW, config, setup, softener } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const declaration = (list, key) => manifest[list].find((entry) => entry.key === key);

test('the first read only seeds the alert flags', async () => {
  const { gladys, service } = setup({ answers: [[softener({ daysLeft: 3, lidInPlace: false })]] });
  await service.refresh(config);
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('low_salt fires once when the autonomy crosses the threshold', async () => {
  const { gladys, service } = setup({
    answers: [
      [softener({ daysLeft: 20 })],
      [softener({ daysLeft: 14 })],
      [softener({ daysLeft: 10 })],
    ],
  });
  await service.refresh(config);
  await service.refresh(config);
  await service.refresh(config);
  const events = gladys.fake.sceneEvents;
  assert.equal(events.length, 1, 'one event per transition, not per read');
  assert.equal(events[0].key, LOW_SALT_TRIGGER);
  assert.equal(events[0].data.days_left, 14);
});

test('low_salt fires again after the salt was refilled', async () => {
  const { gladys, service } = setup({
    answers: [
      [softener({ daysLeft: 5 })],
      [softener({ daysLeft: 90 })],
      [softener({ daysLeft: 5 })],
    ],
  });
  for (let i = 0; i < 3; i += 1) {
    await service.refresh(config);
  }
  assert.equal(gladys.fake.sceneEvents.length, 1);
});

test('lid_removed fires when the lid leaves its place', async () => {
  const { gladys, service } = setup({ answers: [[softener()], [softener({ lidInPlace: false })]] });
  await service.refresh(config);
  await service.refresh(config);
  assert.deepEqual(
    gladys.fake.sceneEvents.map((e) => e.key),
    [LID_REMOVED_TRIGGER],
  );
});

test('softener_offline fires when the last report is too old', async () => {
  const { gladys, service } = setup({
    answers: [[softener()], [softener({ lastUpdate: NOW - OFFLINE_AFTER_MS - 3600_000 })]],
  });
  await service.refresh(config);
  await service.refresh(config);
  const [event] = gladys.fake.sceneEvents;
  assert.equal(event.key, SOFTENER_OFFLINE_TRIGGER);
  assert.equal(event.data.hours_since_update, 49);
});

test('event data only carries primitive keys the trigger declares', async () => {
  const { gladys, service } = setup({
    answers: [
      [softener()],
      [softener({ daysLeft: 1, lidInPlace: false, lastUpdate: NOW - OFFLINE_AFTER_MS - 1 })],
    ],
  });
  await service.refresh(config);
  await service.refresh(config);
  assert.equal(gladys.fake.sceneEvents.length, 3);
  for (const { key, data } of gladys.fake.sceneEvents) {
    const trigger = declaration('scene_triggers', key);
    const declared = [...trigger.fields, ...trigger.variables].map((f) => f.key);
    for (const [name, value] of Object.entries(data)) {
      assert.ok(declared.includes(name), `${key}: data.${name} is not declared`);
      assert.notEqual(typeof value, 'object');
    }
  }
});

test('the event device filter is the device external id', async () => {
  const { gladys, service } = setup({ answers: [[softener()], [softener({ daysLeft: 1 })]] });
  await service.refresh(config);
  await service.refresh(config);
  assert.equal(gladys.fake.sceneEvents[0].data.device, 'ext:test-integration:softener:AC000W1');
});

test('refresh_softeners reads the cloud and returns its declared outputs', async () => {
  const { gladys, service } = setup({
    answers: [[softener({ daysLeft: 30 }), softener({ serial: 'B', daysLeft: 12 })]],
  });
  const outputs = await SCENE_ACTIONS.refresh_softeners(gladys, { service, config });
  assert.deepEqual(outputs, { softeners: 2, lowest_autonomy_days: 12 });
  const declared = declaration('scene_actions', 'refresh_softeners').outputs.map((o) => o.key);
  assert.deepEqual(Object.keys(outputs), declared);
});

test('the action fires no scene event by itself', async () => {
  const { gladys, service } = setup();
  await SCENE_ACTIONS.refresh_softeners(gladys, { service, config });
  assert.equal(gladys.fake.sceneEvents.length, 0);
});
