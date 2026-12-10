// -----------------------------------------------------------------------------
// Scene actions (SDK v0.14+, Gladys 5.1+), declared in the manifest
// `scene_actions` field and registered by index.js with `onSceneAction`.
// Scene TRIGGERS are fired by the refresh service, see src/devices/index.js.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  // Read the cloud now instead of waiting for the next poll. Never fires a
  // scene event as a consequence of the action itself: events come from the
  // transitions seen by the shared refresh.
  async refresh_softeners(gladys, { service, config }) {
    logger.info('Scene action refresh_softeners');
    const softeners = await service.refresh(config);
    const lowest = softeners.reduce(
      (min, softener) => (min === null ? softener.daysLeft : Math.min(min, softener.daysLeft)),
      null,
    );
    return { softeners: softeners.length, lowest_autonomy_days: lowest ?? 0 };
  },
};
