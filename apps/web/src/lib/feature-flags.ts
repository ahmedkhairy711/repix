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
