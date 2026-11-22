export function isMessagingChannelsEnabled(rawValue: unknown): boolean {
  if (typeof rawValue !== 'string') {
    return true;
  }
  return rawValue.trim().toLowerCase() !== 'false';
}

const rawEnvMessagingFlag: unknown = import.meta.env.VITE_ENABLE_MESSAGING_CHANNELS;

/**
 * Controls visibility of WhatsApp/Messenger Inbox, Leads, and Channels UI.
 * Set `VITE_ENABLE_MESSAGING_CHANNELS=false` to launch in AI Assistant / Copilot-only mode.
 */
export const MESSAGING_CHANNELS_ENABLED = isMessagingChannelsEnabled(rawEnvMessagingFlag);

const rawChromeStoreUrl: unknown = import.meta.env.VITE_CHROME_EXTENSION_URL;

/**
 * Optional Chrome Web Store URL once published. When empty, UI serves the instant
 * downloadable beta bundle (`/downloads/repix-chrome-extension.zip`) with a 3-step install guide.
 */
export const CHROME_EXTENSION_STORE_URL: string | null =
  typeof rawChromeStoreUrl === 'string' && rawChromeStoreUrl.trim().startsWith('https://')
    ? rawChromeStoreUrl.trim()
    : null;

const rawUpgradeContactUrl: unknown = import.meta.env.VITE_UPGRADE_CONTACT_URL;

/**
 * Contact link opened when a workspace clicks "Contact to Upgrade" (WhatsApp `https://wa.me/...`
 * or `mailto:...`). Falls back to a mailto link when not configured in env.
 */
export const UPGRADE_CONTACT_URL: string =
  typeof rawUpgradeContactUrl === 'string' &&
  (rawUpgradeContactUrl.trim().startsWith('https://') ||
    rawUpgradeContactUrl.trim().startsWith('mailto:'))
    ? rawUpgradeContactUrl.trim()
    : 'mailto:support@repix.ai?subject=Repix%20Workspace%20Upgrade';
