import { createHmac, timingSafeEqual } from 'node:crypto';
import { ChannelProviderKind, ChannelStatus } from '@repix/contracts';
import {
  InvalidChannelPayloadError,
  type ChannelProvider,
  type ConnectionStatusInput,
  type ConnectionStatusResult,
  type DeliveryStatus,
  type FetchMediaInput,
  type FetchMediaResult,
  type NormalizedAttachment,
  type NormalizedEvent,
  type NormalizedMessageEvent,
  type NormalizedStatusEvent,
  type SendMessageResult,
  type SendTextInput,
  type WebhookVerificationInput,
} from '../../contracts/channel-provider.js';

export interface WhatsAppProviderConfig {
  appSecret: string;
  verifyToken: string;
  graphApiVersion: string;
  graphBaseUrl?: string;
}

const SIGNATURE_HEADER = 'x-hub-signature-256';
const SIGNATURE_PREFIX = 'sha256=';
const WEBHOOK_OBJECT = 'whatsapp_business_account';
const MESSAGES_FIELD = 'messages';
const REQUEST_TIMEOUT_MS = 10_000;
/** Meta serves media downloads from this domain; anything else is refused (SSRF). */
const MEDIA_HOST_SUFFIX = '.fbsbx.com';
const ATTACHMENT_TYPES = new Set(['image', 'audio', 'video', 'document', 'sticker']);
/** Temporary failures per Meta's error code reference. */
const RETRYABLE_ERROR_CODES = new Set([1, 2, 4, 80007, 130429, 131016, 133004]);

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value))
    : null;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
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

function constantTimeEquals(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  return left.length === right.length && timingSafeEqual(left, right);
}

function metaErrorCode(body: unknown): number | null {
  const code = asRecord(asRecord(body)?.error)?.code;
  return typeof code === 'number' ? code : null;
}

/** WhatsApp Business Platform (Cloud API). Shared by all tenants; credentials come per call. */
export class WhatsAppProvider implements ChannelProvider {
  readonly kind = ChannelProviderKind.WhatsApp;
  private readonly graphUrl: string;

  constructor(
    private readonly config: WhatsAppProviderConfig,
    private readonly fetchFn: typeof fetch = fetch,
  ) {
    this.graphUrl = `${config.graphBaseUrl ?? 'https://graph.facebook.com'}/${config.graphApiVersion}`;
  }

  verifyWebhook(input: WebhookVerificationInput): boolean {
    const header = input.headers[SIGNATURE_HEADER];
    if (typeof header !== 'string' || !header.startsWith(SIGNATURE_PREFIX)) {
      return false;
    }
    const expected = createHmac('sha256', this.config.appSecret).update(input.rawBody).digest();
    const provided = Buffer.from(header.slice(SIGNATURE_PREFIX.length), 'hex');
    return provided.length === expected.length && timingSafeEqual(provided, expected);
  }

  verifySubscription(query: Readonly<Record<string, unknown>>): string | null {
    const token = query['hub.verify_token'];
    const challenge = query['hub.challenge'];
    return query['hub.mode'] === 'subscribe' &&
      typeof token === 'string' &&
      constantTimeEquals(token, this.config.verifyToken) &&
      typeof challenge === 'string'
      ? challenge
      : null;
  }

  parseIncomingEvent(payload: unknown): Promise<NormalizedEvent[]> {
    try {
      return Promise.resolve(this.parse(payload));
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error('Parse failed'));
    }
  }

  async sendTextMessage(input: SendTextInput): Promise<SendMessageResult> {
    // The Cloud API has no idempotency key; duplicate protection belongs to the caller's send record.
    const accessToken = input.credentials.accessToken;
    if (!accessToken) {
      return { outcome: 'failed', retryable: false, errorCode: 'MISSING_CREDENTIALS' };
    }

    let response: Response;
    try {
      response = await this.fetchFn(`${this.graphUrl}/${input.externalAccountId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: input.externalContactId,
          type: 'text',
          text: { preview_url: false, body: input.text },
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      return { outcome: 'failed', retryable: true, errorCode: 'NETWORK_ERROR' };
    }

    const body: unknown = await response.json().catch(() => null);
    if (response.ok) {
      const messageId = asString(asRecord(asArray(asRecord(body)?.messages)[0])?.id);
      return messageId
        ? { outcome: 'sent', externalMessageId: messageId }
        : { outcome: 'failed', retryable: false, errorCode: 'UNEXPECTED_RESPONSE' };
    }

    const code = metaErrorCode(body);
    return {
      outcome: 'failed',
      retryable:
        response.status === 429 ||
        response.status >= 500 ||
        (code !== null && RETRYABLE_ERROR_CODES.has(code)),
      errorCode: code === null ? `HTTP_${String(response.status)}` : `META_${String(code)}`,
    };
  }

  /** Throws on network failure, so the caller can tell an outage from a bad credential. */
  async getConnectionStatus(input: ConnectionStatusInput): Promise<ConnectionStatusResult> {
    const accessToken = input.credentials.accessToken;
    if (!accessToken) {
      return { status: ChannelStatus.NeedsAttention, errorCode: 'MISSING_CREDENTIALS' };
    }
    const response = await this.fetchFn(`${this.graphUrl}/${input.externalAccountId}?fields=id`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (response.ok) {
      return { status: ChannelStatus.Connected, errorCode: null };
    }
    const code = metaErrorCode(await response.json().catch(() => null));
    return {
      status: ChannelStatus.NeedsAttention,
      errorCode: code === null ? `HTTP_${String(response.status)}` : `META_${String(code)}`,
    };
  }

  /** Two steps: resolve the media ID to a short-lived URL, then download it with the token. */
  async fetchMedia(input: FetchMediaInput): Promise<FetchMediaResult> {
    const accessToken = input.credentials.accessToken;
    if (!accessToken) {
      return { outcome: 'failed', errorCode: 'MISSING_CREDENTIALS' };
    }
    const headers = { Authorization: `Bearer ${accessToken}` };

    try {
      const lookup = await this.fetchFn(
        `${this.graphUrl}/${encodeURIComponent(input.mediaId)}?phone_number_id=${encodeURIComponent(input.externalAccountId)}`,
        { headers, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
      );
      const meta: unknown = await lookup.json().catch(() => null);
      if (!lookup.ok) {
        const code = metaErrorCode(meta);
        return {
          outcome: 'failed',
          errorCode: code === null ? `HTTP_${String(lookup.status)}` : `META_${String(code)}`,
        };
      }
      const record = asRecord(meta);
      const fileSize = record?.file_size;
      if (typeof fileSize === 'number' && fileSize > input.maxBytes) {
        return { outcome: 'failed', errorCode: 'MEDIA_TOO_LARGE' };
      }
      const rawUrl = asString(record?.url);
      const url = rawUrl ? URL.parse(rawUrl) : null;
      if (!url || url.protocol !== 'https:' || !url.hostname.endsWith(MEDIA_HOST_SUFFIX)) {
        return { outcome: 'failed', errorCode: 'MEDIA_URL_REJECTED' };
      }

      const download = await this.fetchFn(url, {
        headers,
        redirect: 'error',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!download.ok) {
        return { outcome: 'failed', errorCode: `HTTP_${String(download.status)}` };
      }
      if (Number(download.headers.get('content-length') ?? 0) > input.maxBytes) {
        return { outcome: 'failed', errorCode: 'MEDIA_TOO_LARGE' };
      }
      const data = Buffer.from(await download.arrayBuffer());
      if (data.length > input.maxBytes) {
        return { outcome: 'failed', errorCode: 'MEDIA_TOO_LARGE' };
      }
      return {
        outcome: 'fetched',
        contentType:
          asString(record?.mime_type) ??
          download.headers.get('content-type') ??
          'application/octet-stream',
        data,
      };
    } catch {
      return { outcome: 'failed', errorCode: 'NETWORK_ERROR' };
    }
  }

  private parse(payload: unknown): NormalizedEvent[] {
    const root = asRecord(payload);
    if (!root || root.object !== WEBHOOK_OBJECT || !Array.isArray(root.entry)) {
      throw new InvalidChannelPayloadError(this.kind);
    }

    const events: NormalizedEvent[] = [];
    for (const rawEntry of root.entry) {
      const changes = asRecord(rawEntry)?.changes;
      if (!Array.isArray(changes)) {
        throw new InvalidChannelPayloadError(this.kind);
      }
      for (const rawChange of changes) {
        const change = asRecord(rawChange);
        if (!change) {
          throw new InvalidChannelPayloadError(this.kind);
        }
        if (change.field === MESSAGES_FIELD) {
          events.push(...this.parseMessagesValue(change.value));
        }
      }
    }
    return events;
  }

  private parseMessagesValue(rawValue: unknown): NormalizedEvent[] {
    const value = asRecord(rawValue);
    const accountId = asString(asRecord(value?.metadata)?.phone_number_id);
    if (!value || !accountId) {
      throw new InvalidChannelPayloadError(this.kind);
    }

    const names = new Map<string, string>();
    for (const rawContact of asArray(value.contacts)) {
      const contact = asRecord(rawContact);
      const waId = asString(contact?.wa_id);
      const name = asString(asRecord(contact?.profile)?.name);
      if (waId && name) {
        names.set(waId, name);
      }
    }

    return [
      ...asArray(value.messages).map((raw) => this.parseMessage(raw, accountId, names)),
      ...asArray(value.statuses).flatMap((raw) => this.parseStatus(raw, accountId)),
    ];
  }

  private parseMessage(
    raw: unknown,
    accountId: string,
    names: ReadonlyMap<string, string>,
  ): NormalizedMessageEvent {
    const message = asRecord(raw);
    const id = asString(message?.id);
    const from = asString(message?.from);
    const type = asString(message?.type);
    if (!message || !id || !from || !type) {
      throw new InvalidChannelPayloadError(this.kind);
    }

    let messageType: NormalizedMessageEvent['messageType'] = 'unsupported';
    let text: string | null = null;
    const attachments: NormalizedAttachment[] = [];
    if (type === 'text') {
      text = asString(asRecord(message.text)?.body);
      messageType = text === null ? 'unsupported' : 'text';
    } else if (ATTACHMENT_TYPES.has(type)) {
      const media = asRecord(message[type]);
      messageType = 'attachment';
      text = asString(media?.caption);
      attachments.push({
        kind: type,
        mimeType: asString(media?.mime_type),
        externalId: asString(media?.id),
      });
    }

    return {
      kind: 'message',
      provider: this.kind,
      externalEventId: id,
      externalAccountId: accountId,
      externalMessageId: id,
      externalConversationId: from,
      externalContactId: from,
      contactDisplayName: names.get(from) ?? null,
      direction: 'inbound',
      messageType,
      text,
      attachments,
      occurredAt: this.parseTimestamp(message.timestamp),
    };
  }

  private parseStatus(raw: unknown, accountId: string): NormalizedStatusEvent[] {
    const status = asRecord(raw);
    const id = asString(status?.id);
    if (!status || !id) {
      throw new InvalidChannelPayloadError(this.kind);
    }
    const value = asDeliveryStatus(status.status);
    if (!value) {
      return [];
    }
    const errorCode = asRecord(asArray(status.errors)[0])?.code;
    return [
      {
        kind: 'status',
        provider: this.kind,
        // Several statuses share one message ID.
        externalEventId: `${id}:${value}`,
        externalAccountId: accountId,
        externalMessageId: id,
        status: value,
        errorCode: typeof errorCode === 'number' ? `META_${String(errorCode)}` : null,
        occurredAt: this.parseTimestamp(status.timestamp),
      },
    ];
  }

  private parseTimestamp(raw: unknown): Date {
    const seconds = typeof raw === 'string' || typeof raw === 'number' ? Number(raw) : Number.NaN;
    if (!Number.isFinite(seconds)) {
      throw new InvalidChannelPayloadError(this.kind);
    }
    return new Date(seconds * 1000);
  }
}
