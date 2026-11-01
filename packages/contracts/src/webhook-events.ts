/** Webhook event contracts (`007-webhook-ingestion`). */
import type { ChannelProviderKind } from './channels.js';

export const WebhookEventStatus = {
  Received: 'received',
  Processing: 'processing',
  Processed: 'processed',
  Failed: 'failed',
  Invalid: 'invalid',
  Unroutable: 'unroutable',
} as const;
export type WebhookEventStatus = (typeof WebhookEventStatus)[keyof typeof WebhookEventStatus];

export interface WebhookEventDto {
  id: string;
  provider: ChannelProviderKind;
  status: WebhookEventStatus;
  attempts: number;
  lastErrorCode: string | null;
  receivedAt: string;
  processedAt: string | null;
}

export interface WebhookEventListDto {
  items: WebhookEventDto[];
}
