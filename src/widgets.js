// -----------------------------------------------------------------------------
// Dashboard widget (SDK v0.14+, Gladys 5.1+): the salt status of every
// softener, with a refresh button. The manifest `widgets` field declares its
// identity; at runtime the integration returns a declarative content that the
// core renders with its own theme and translations.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS, createLogger } from '@gladysassistant/integration-sdk';
import { FEATURE, softenerIds } from './devices/softener.js';

const logger = createLogger({ name: 'widgets' });

// Widget key, as declared in the manifest `widgets` field.
export const SALT_STATUS_WIDGET = 'salt_status';

// Keys of the `button` actions the content declares.
const ACTIONS = { REFRESH: 'refresh' };

const NO_DATA = {
  en: 'No softener yet: fill in your AquaCell account in the configuration.',
  fr: 'Aucun adoucisseur : renseignez votre compte AquaCell dans la configuration.',
  de: 'Noch kein Enthärter: Tragen Sie Ihr AquaCell-Konto in der Konfiguration ein.',
  es: 'Aún no hay descalcificador: introduzca su cuenta AquaCell en la configuración.',
};
const REFRESH_LABEL = {
  en: 'Refresh',
  fr: 'Rafraîchir',
  de: 'Aktualisieren',
  es: 'Actualizar',
};
const REFRESHED = {
  en: 'Softeners refreshed.',
  fr: 'Adoucisseurs rafraîchis.',
  de: 'Enthärter aktualisiert.',
  es: 'Descalcificadores actualizados.',
};

function colorFor(daysLeft, lowDays) {
  if (daysLeft <= lowDays) {
    return WIDGET_COLORS.DANGER;
  }
  return daysLeft <= lowDays * 2 ? WIDGET_COLORS.WARNING : WIDGET_COLORS.SUCCESS;
}

export const WIDGETS = {
  [SALT_STATUS_WIDGET]: {
    async get(gladys, { service, config }) {
      logger.debug(`onWidgetGet <- ${SALT_STATUS_WIDGET}`);
      const softeners = service.softeners;
      if (softeners.length === 0) {
        return { ttl_seconds: 60, components: [{ type: 'text', text: NO_DATA }] };
      }
      const [first] = softeners;
      const ids = softenerIds(gladys, first.serial);
      return {
        // The rows follow the refresh interval; index.js also nudges the widget
        // after every read.
        ttl_seconds: 300,
        components: [
          // Live tiles of the first softener, bound to its features.
          {
            type: 'gauge',
            label: { en: 'Salt (left)', fr: 'Sel (gauche)', de: 'Salz (links)', es: 'Sal (izq.)' },
            device_feature: ids.feature(FEATURE.SALT_LEFT),
            min: 0,
            max: 100,
          },
          {
            type: 'gauge',
            label: {
              en: 'Salt (right)',
              fr: 'Sel (droite)',
              de: 'Salz (rechts)',
              es: 'Sal (der.)',
            },
            device_feature: ids.feature(FEATURE.SALT_RIGHT),
            min: 0,
            max: 100,
          },
          // One row per softener: salt levels and remaining autonomy.
          {
            type: 'status',
            items: softeners.slice(0, 10).map((softener) => ({
              label: softener.name.slice(0, 40),
              icon: 'droplet',
              value: `${softener.saltLeftPercent}% / ${softener.saltRightPercent}% · ${softener.daysLeft} d`,
              color: colorFor(softener.daysLeft, config.low_salt_days),
            })),
          },
          {
            type: 'button',
            label: REFRESH_LABEL,
            icon: 'refresh-cw',
            style: 'secondary',
            action: { key: ACTIONS.REFRESH },
          },
        ],
      };
    },

    async action(gladys, { actionKey, service, config }) {
      logger.info(`onWidgetAction <- ${SALT_STATUS_WIDGET}.${actionKey}`);
      if (actionKey === ACTIONS.REFRESH) {
        await service.refresh(config);
        return REFRESHED;
      }
      // Throwing acks the action as failed: the message reaches the user.
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};

/**
 * Freshness nudge: ask the core to re-pull every widget NOW instead of waiting
 * for the content TTL (fire-and-forget, rate-limited core-side).
 */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
