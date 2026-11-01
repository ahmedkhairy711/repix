import type { NormalizedEvent } from '../channels/contracts/channel-provider.js';

export const WEBHOOK_EVENT_HANDLER = Symbol('WEBHOOK_EVENT_HANDLER');

export interface RoutedWebhookEvent {
  tenantId: string;
  channelId: string;
  event: NormalizedEvent;
}

/** May run more than once for one event, so implementations must be idempotent. */
export interface WebhookEventHandler {
  handle(routed: RoutedWebhookEvent): Promise<void>;
}
