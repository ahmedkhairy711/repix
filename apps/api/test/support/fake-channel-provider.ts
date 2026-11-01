import { createHmac, timingSafeEqual } from 'node:crypto';
import type { ChannelProviderKind } from '@repix/contracts';
import {
  InvalidChannelPayloadError,
  type ChannelProvider,
  type ConnectionStatusInput,
  type ConnectionStatusResult,
  type DeliveryStatus,
  type NormalizedEvent,
  type SendMessageResult,
  type SendTextInput,
  type WebhookVerificationInput,
} from '../../src/modules/channels/contracts/channel-provider.js';

export const FAKE_SIGNATURE_HEADER = 'x-fake-signature';
export const FAKE_WEBHOOK_SECRET = 'fake-webhook-secret';
export const FAKE_VERIFY_TOKEN = 'fake-verify-token';
const EXPIRED_TOKEN = 'expired-token';
const EXPIRED_ERROR_CODE = 'E_TOKEN_EXPIRED';

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value))
    : null;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function asDeliveryStatus(value: unknown): DeliveryStatus | null {
  switch (value) {
    case 'sent':
    case 'delivered':
    case 'read':
    case 'failed':
      return value;
    default:
      return null;
  }
}

/** In-memory provider for tests. It models no real provider's payloads. */
export class FakeChannelProvider implements ChannelProvider {
  readonly sent: SendTextInput[] = [];
  statusCheckError: Error | null = null;

  constructor(readonly kind: ChannelProviderKind) {}

  verifyWebhook(input: WebhookVerificationInput): boolean {
    const signature = input.headers[FAKE_SIGNATURE_HEADER];
    if (typeof signature !== 'string') {
      return false;
    }
    const expected = createHmac('sha256', FAKE_WEBHOOK_SECRET).update(input.rawBody).digest();
    const provided = Buffer.from(signature, 'hex');
    return provided.length === expected.length && timingSafeEqual(provided, expected);
  }

  verifySubscription(query: Readonly<Record<string, unknown>>): string | null {
    return query.token === FAKE_VERIFY_TOKEN && typeof query.challenge === 'string'
      ? query.challenge
      : null;
  }

  parseIncomingEvent(payload: unknown): Promise<NormalizedEvent[]> {
    try {
      const events = asRecord(payload)?.events;
      return Promise.resolve(
        Array.isArray(events)
          ? events.map((event) => this.parseOne(event))
          : [this.parseOne(payload)],
      );
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error('Parse failed'));
    }
  }

  sendTextMessage(input: SendTextInput): Promise<SendMessageResult> {
    if (input.credentials.accessToken === EXPIRED_TOKEN) {
      return Promise.resolve({
        outcome: 'failed',
        retryable: false,
        errorCode: EXPIRED_ERROR_CODE,
      });
    }
    this.sent.push(input);
    return Promise.resolve({
      outcome: 'sent',
      externalMessageId: `sent-${input.idempotencyKey}`,
    });
  }

  getConnectionStatus(input: ConnectionStatusInput): Promise<ConnectionStatusResult> {
    if (this.statusCheckError) {
      return Promise.reject(this.statusCheckError);
    }
    return Promise.resolve(
      input.credentials.accessToken === EXPIRED_TOKEN
        ? { status: 'needs_attention', errorCode: EXPIRED_ERROR_CODE }
        : { status: 'connected', errorCode: null },
    );
  }

  private parseOne(payload: unknown): NormalizedEvent {
    const root = asRecord(payload);
    const externalEventId = asString(root?.id);
    const externalAccountId = asString(root?.account);
    const at = asString(root?.at);
    if (!root || !externalEventId || !externalAccountId || !at) {
      throw new InvalidChannelPayloadError(this.kind);
    }
    const base = {
      provider: this.kind,
      externalEventId,
      externalAccountId,
      occurredAt: new Date(at),
    };

    const status = asRecord(root.status);
    if (status) {
      const externalMessageId = asString(status.messageId);
      const value = asDeliveryStatus(status.value);
      if (!externalMessageId || !value) {
        throw new InvalidChannelPayloadError(this.kind);
      }
      return {
        ...base,
        kind: 'status',
        externalMessageId,
        status: value,
        errorCode: asString(status.errorCode),
      };
    }

    const message = asRecord(root.message);
    const externalMessageId = asString(message?.id);
    const from = asString(message?.from);
    if (!message || !externalMessageId || !from) {
      throw new InvalidChannelPayloadError(this.kind);
    }
    const text = message.type === 'text' ? asString(message.text) : null;
    return {
      ...base,
      kind: 'message',
      externalMessageId,
      externalConversationId: from,
      externalContactId: from,
      contactDisplayName: null,
      direction: 'inbound',
      messageType: text === null ? 'unsupported' : 'text',
      text,
      attachments: [],
    };
  }
}
