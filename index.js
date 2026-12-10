// -----------------------------------------------------------------------------
// Entry point of the AquaCell integration for Gladys.
//
// SDK wiring only: the handlers are registered BEFORE connect(); the cloud
// logic lives in src/aquacell/ (client) and src/devices/ (shared refresh).
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { hasCredentials, normalizeConfig } from './src/config.js';
import { createService } from './src/devices/index.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();
const service = createService(gladys);

// Current configuration (hot-reloaded via onConfigUpdated).
let config = normalizeConfig();

// Read the cloud, publish the devices and states, nudge the dashboards.
async function syncAccount() {
  if (!hasCredentials(config)) {
    await service.refresh(config).catch(() => {}); // reports "not configured"
    return;
  }
  await gladys.publishDiscoveredDevices(await service.discover(config));
  refreshWidgets(gladys);
}

// --- Discovery: Gladys asks for the list of devices --------------------------
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> publishing discovered devices');
  await syncAccount();
});

// --- Polling: Gladys polls each softener once a minute ------------------------
// One cloud call serves all of them, at the interval the user chose.
gladys.onPoll(async () => {
  if (!hasCredentials(config)) {
    return;
  }
  if (await service.poll(config)) {
    refreshWidgets(gladys);
  }
});

// --- Manifest action: the "Test the connection" button ----------------------
gladys.onAction('test_connection', async () => {
  if (!hasCredentials(config)) {
    throw new Error('Enter the email and password first.');
  }
  const softeners = await service.refresh(config);
  return {
    en: `Connection OK: ${softeners.length} softener(s) found.`,
    fr: `Connexion OK : ${softeners.length} adoucisseur(s) trouvé(s).`,
    de: `Verbindung OK: ${softeners.length} Enthärter gefunden.`,
    es: `Conexión OK: ${softeners.length} descalcificador(es) encontrado(s).`,
  };
});

// --- Scene actions ------------------------------------------------------------
for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(actionKey, () => handler(gladys, { service, config }));
}

// --- Dashboard widgets --------------------------------------------------------
for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(widgetKey, (request) => widget.get(gladys, { ...request, service, config }));
  gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
    widget.action(gladys, { actionKey, params, settings, service, config }),
  );
}

// --- Configuration updated by the user ---------------------------------------
gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  config = normalizeConfig(newConfig);
  service.reset();
  await syncAccount().catch((err) => logger.error('Sync after config update failed', err));
});

// --- Connection lifecycle ----------------------------------------------------
gladys.on('connected', async () => {
  try {
    config = normalizeConfig(await gladys.getConfig());
    await syncAccount();
  } catch (err) {
    // The service already reported the status; the next poll retries.
    logger.error('Post-connection initialization failed', err);
  }
});

gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
});

logger.info('Starting the AquaCell integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
