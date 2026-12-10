import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDevice, buildStates, softenerIds } from '../src/devices/softener.js';
import { AuthenticationError, config, setup, softener } from './helpers.js';
import { normalizeConfig } from '../src/config.js';

test('Gladys accepts the discovery payload', async () => {
  const gladys = createFakeGladys();
  await gladys.publishDiscoveredDevices([buildDevice(gladys, softener())]);
  assert.equal(gladys.fake.discoveredDevices.length, 1);
});

test('every feature carries name, min, max, read_only and has_feedback', () => {
  const gladys = createFakeGladys();
  for (const feature of buildDevice(gladys, softener()).features) {
    for (const key of ['name', 'min', 'max', 'read_only', 'has_feedback']) {
      assert.notEqual(feature[key], undefined, `${feature.external_id}: ${key}`);
    }
  }
});

test('the external id is built from the cloud serial, not the name', () => {
  const gladys = createFakeGladys();
  const a = buildDevice(gladys, softener({ name: 'Kitchen' }));
  const b = buildDevice(gladys, softener({ name: 'Renamed' }));
  assert.equal(a.external_id, b.external_id);
  assert.equal(a.external_id, softenerIds(gladys, 'AC000W1').device);
});

test('buildStates maps the wifi level and skips unknown values', () => {
  const gladys = createFakeGladys();
  const states = buildStates(gladys, softener({ wifiLevel: 'weird' }));
  assert.equal(states.length, 6, 'no wifi state');
  const wifi = buildStates(gladys, softener({ wifiLevel: 'medium' })).find((s) =>
    s.device_feature_external_id.endsWith('wifi-quality'),
  );
  assert.equal(wifi.state, 60);
});

test('every published state targets a feature of the device', () => {
  const gladys = createFakeGladys();
  const ids = new Set(buildDevice(gladys, softener()).features.map((f) => f.external_id));
  for (const state of buildStates(gladys, softener())) {
    assert.ok(ids.has(state.device_feature_external_id));
  }
});

test('discover reads the cloud and returns one device per softener', async () => {
  const { service } = setup({ answers: [[softener(), softener({ serial: 'B', name: 'Garage' })]] });
  const devices = await service.discover(config);
  assert.equal(devices.length, 2);
});

test('refresh publishes the states and reports a connected status', async () => {
  const { gladys, service } = setup();
  await service.refresh(config);
  assert.equal(gladys.fake.states.length, 7);
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('poll reads once per refresh interval, whatever the number of devices', async () => {
  const { service, stats, clock } = setup();
  assert.equal(await service.poll(config), true);
  assert.equal(await service.poll(config), false);
  clock.now += 899_000; // 15 min minus 1 s: inside the half-minute tolerance
  assert.equal(await service.poll(config), true);
  assert.equal(await service.poll(config), false);
  assert.equal(stats.reads, 2);
});

test('concurrent refreshes share one cloud read', async () => {
  const { service, stats } = setup();
  await Promise.all([service.refresh(config), service.refresh(config)]);
  assert.equal(stats.reads, 1);
});

test('a refused login is reported to the user', async () => {
  const { gladys, service } = setup({ answers: [new AuthenticationError('no')] });
  await assert.rejects(service.refresh(config), AuthenticationError);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /email or password/);
});

test('an unreachable cloud is reported, then recovers', async () => {
  const { gladys, service } = setup({ answers: [new Error('down'), [softener()]] });
  await assert.rejects(service.refresh(config), /down/);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  await service.refresh(config);
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('without credentials nothing is read', async () => {
  const { gladys, service, stats } = setup();
  await assert.rejects(service.refresh(normalizeConfig()), /not configured/);
  assert.equal(stats.reads, 0);
  assert.equal(gladys.fake.connectionStatus.connected, false);
});
