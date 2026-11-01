import type { ChannelProviderKind, ChannelStatus } from '@repix/contracts';

/** Per-channel secrets. Each provider owns and validates its own shape. */
export type ChannelCredentials = Readonly<Record<string, string>>;

export interface WebhookVerificationInput {
  /** The exact request bytes; signatures do not survive re-serialization. */
  rawBody: Buffer;
  headers: Readonly<Record<string, string | string[] | undefined>>;
}

export const MessageDirection = {
  Inbound: 'inbound',
  /** A message sent from outside Repix on the same account, when the provider reports it. */
  Outbound: 'outbound',
} as const;
export type MessageDirection = (typeof MessageDirection)[keyof typeof MessageDirection];

export const NormalizedMessageType = {
  Text: 'text',
  Attachment: 'attachment',
  /** Kept rather than dropped, so nothing is silently lost. */
  Unsupported: 'unsupported',
} as const;
export type NormalizedMessageType =
  (typeof NormalizedMessageType)[keyof typeof NormalizedMessageType];

export const DeliveryStatus = {
  Sent: 'sent',
  Delivered: 'delivered',
  Read: 'read',
  Failed: 'failed',
} as const;
export type DeliveryStatus = (typeof DeliveryStatus)[keyof typeof DeliveryStatus];

export interface NormalizedAttachment {
  kind: string;
  mimeType: string | null;
  externalId: string | null;
}

interface NormalizedEventBase {
  provider: ChannelProviderKind;
  /** Stable across provider redeliveries; the idempotency key for ingestion. */
  externalEventId: string;
  /** The account the event belongs to; routes it to its tenant and channel. */
  externalAccountId: string;
  occurredAt: Date;
}

export interface NormalizedMessageEvent extends NormalizedEventBase {
  kind: 'message';
  externalMessageId: string;
  externalConversationId: string;
  externalContactId: string;
  /** The customer's self-chosen profile name, when the provider sends one. */
  contactDisplayName: string | null;
  direction: MessageDirection;
  messageType: NormalizedMessageType;
  text: string | null;
  /** Metadata only; attachment content is never fetched here. */
  attachments: NormalizedAttachment[];
}

export interface NormalizedStatusEvent extends NormalizedEventBase {
  kind: 'status';
  externalMessageId: string;
  status: DeliveryStatus;
  errorCode: string | null;
}

export type NormalizedEvent = NormalizedMessageEvent | NormalizedStatusEvent;

export interface SendTextInput {
  credentials: ChannelCredentials;
  externalAccountId: string;
  externalContactId: string;
  text: string;
  /** Stable across retries of one logical message. */
  idempotencyKey: string;
}

/** Provider rejections are results, not exceptions, so callers must decide on retry. */
export type SendMessageResult =
  | { outcome: 'sent'; externalMessageId: string }
  | { outcome: 'failed'; retryable: boolean; errorCode: string };

export interface ConnectionStatusInput {
  credentials: ChannelCredentials;
  externalAccountId: string;
}

export interface ConnectionStatusResult {
  status: Exclude<ChannelStatus, 'disconnected'>;
  errorCode: string | null;
}

export interface FetchMediaInput {
  credentials: ChannelCredentials;
  externalAccountId: string;
  mediaId: string;
  /** Larger media is refused without being fully downloaded. */
  maxBytes: number;
}

export type FetchMediaResult =
  | { outcome: 'fetched'; contentType: string; data: Buffer }
  | { outcome: 'failed'; errorCode: string };

/** Raised for structurally invalid payloads. The message never includes payload content. */
export class InvalidChannelPayloadError extends Error {
  constructor(provider: ChannelProviderKind) {
    super(`Invalid ${provider} webhook payload`);
    this.name = 'InvalidChannelPayloadError';
  }
}

/**
 * The only surface between channels and the rest of the API. Implementations are
 * shared across tenants and hold no per-tenant state.
 */
export interface ChannelProvider {
  readonly kind: ChannelProviderKind;
  /** Returns false for any missing or invalid signature; never throws for bad input. */
  verifyWebhook(input: WebhookVerificationInput): boolean;
  /** The response to a subscription check, or null to refuse it. */
  verifySubscription(query: Readonly<Record<string, unknown>>): string | null;
  /** Throws `InvalidChannelPayloadError` for a malformed payload. */
  parseIncomingEvent(payload: unknown): Promise<NormalizedEvent[]>;
  sendTextMessage(input: SendTextInput): Promise<SendMessageResult>;
  getConnectionStatus(input: ConnectionStatusInput): Promise<ConnectionStatusResult>;
  /** Downloads inbound media on demand. Media is never stored by Repix. */
  fetchMedia(input: FetchMediaInput): Promise<FetchMediaResult>;
}
