import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { buildDevice } from '../src/devices/softener.js';
import { SALT_STATUS_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { config, setup, softener } from './helpers.js';

const widget = WIDGETS[SALT_STATUS_WIDGET];

async function content(answers) {
  const ctx = setup({ answers });
  await ctx.service.refresh(config);
  return { ...ctx, content: await widget.get(ctx.gladys, { service: ctx.service, config }) };
}

test('the salt_status content is rendered exactly as sent', async () => {
  const { content: c } = await content([
    [softener(), softener({ serial: 'B', name: 'Garage', daysLeft: 5 })],
  ]);
  assert.deepEqual(validateWidgetContent(c), []);
});

test('the content is valid with no softener yet', async () => {
  const ctx = setup();
  const c = await widget.get(ctx.gladys, { service: ctx.service, config });
  assert.deepEqual(validateWidgetContent(c), []);
});

test('rows are colored by remaining autonomy', async () => {
  const { content: c } = await content([
    [
      softener({ daysLeft: 90 }),
      softener({ serial: 'B', daysLeft: 20 }),
      softener({ serial: 'C', daysLeft: 3 }),
    ],
  ]);
  const status = c.components.find((component) => component.type === 'status');
  assert.deepEqual(
    status.items.map((i) => i.color),
    ['success', 'warning', 'danger'],
  );
});

test('the live tiles reference features the integration publishes', async () => {
  const { gladys, content: c } = await content([[softener()]]);
  const ids = new Set(buildDevice(gladys, softener()).features.map((f) => f.external_id));
  const tiles = c.components.filter((component) => component.device_feature);
  assert.ok(tiles.length > 0);
  for (const tile of tiles) {
    assert.ok(ids.has(tile.device_feature), `unknown feature ${tile.device_feature}`);
  }
});

test('the refresh button reads the cloud and answers a short toast', async () => {
  const { gladys, service, stats } = await content([[softener()]]);
  const before = stats.reads;
  const message = await widget.action(gladys, {
    actionKey: 'refresh',
    params: {},
    service,
    config,
  });
  assert.equal(stats.reads, before + 1);
  assert.ok(message.en && message.en.length <= 200);
});

test('an unknown widget action fails, so the user sees the error', async () => {
  const { gladys, service } = setup();
  await assert.rejects(
    widget.action(gladys, { actionKey: 'nope', service, config }),
    /Unknown widget action/,
  );
});

test('refreshWidgets nudges every widget', () => {
  const { gladys } = setup();
  refreshWidgets(gladys);
  assert.deepEqual(gladys.fake.widgetRefreshes, Object.keys(WIDGETS));
});
