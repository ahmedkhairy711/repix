import { createHmac, timingSafeEqual } from 'node:crypto';
import { ChannelProviderKind, ChannelStatus } from '@repix/contracts';
import {
  InvalidChannelPayloadError,
  type ChannelProvider,
  type ConnectionStatusInput,
  type ConnectionStatusResult,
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

export interface MessengerProviderConfig {
  appSecret: string;
  verifyToken: string;
  graphApiVersion: string;
  graphBaseUrl?: string;
}

const SIGNATURE_HEADER = 'x-hub-signature-256';
const SIGNATURE_PREFIX = 'sha256=';
const WEBHOOK_OBJECT = 'page';
const REQUEST_TIMEOUT_MS = 10_000;
/** Meta Messenger serves attachment downloads only from these CDN domains (SSRF defense). */
const MEDIA_HOST_SUFFIXES = ['.fbsbx.com', '.fbcdn.net'] as const;
/** Temporary failures per Meta Graph API error code reference. */
const RETRYABLE_ERROR_CODES = new Set([1, 2, 4, 17, 32, 613, 80007]);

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

function constantTimeEquals(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  return left.length === right.length && timingSafeEqual(left, right);
}

function metaErrorCode(body: unknown): number | null {
  const code = asRecord(asRecord(body)?.error)?.code;
  return typeof code === 'number' ? code : null;
}

function isAllowedMetaMediaUrl(rawUrl: string): URL | null {
  const parsed = URL.parse(rawUrl);
  if (!parsed || parsed.protocol !== 'https:') {
    return null;
  }
  const allowed = MEDIA_HOST_SUFFIXES.some((suffix) => parsed.hostname.endsWith(suffix));
  return allowed ? parsed : null;
}

function mapAttachmentKind(rawType: string, payload: JsonRecord | null): string | null {
  if (rawType === 'image') {
    return payload && typeof payload.sticker_id === 'number' ? 'sticker' : 'image';
  }
  if (rawType === 'audio' || rawType === 'video') {
    return rawType;
  }
  if (rawType === 'file') {
    return 'document';
  }
  return null;
}

/**
 * Official Meta Messenger Platform provider (`023-messenger-channel-provider`).
 * Shared across tenants; Page access tokens are passed per call and never persisted here.
 */
export class MessengerProvider implements ChannelProvider {
  readonly kind = ChannelProviderKind.Messenger;
  private readonly graphUrl: string;

  constructor(
    private readonly config: MessengerProviderConfig,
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
    const accessToken = input.credentials.accessToken;
    if (!accessToken) {
      return { outcome: 'failed', retryable: false, errorCode: 'MISSING_CREDENTIALS' };
    }

    let response: Response;
    try {
      response = await this.fetchFn(
        `${this.graphUrl}/${encodeURIComponent(input.externalAccountId)}/messages`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messaging_type: 'RESPONSE',
            recipient: { id: input.externalContactId },
            message: { text: input.text },
          }),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        },
      );
    } catch {
      return { outcome: 'failed', retryable: true, errorCode: 'NETWORK_ERROR' };
    }

    const body: unknown = await response.json().catch(() => null);
    if (response.ok) {
      const messageId = asString(asRecord(body)?.message_id);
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

  /** Throws on network failure so callers distinguish outages from bad Page tokens. */
  async getConnectionStatus(input: ConnectionStatusInput): Promise<ConnectionStatusResult> {
    const accessToken = input.credentials.accessToken;
    if (!accessToken) {
      return { status: ChannelStatus.NeedsAttention, errorCode: 'MISSING_CREDENTIALS' };
    }
    const response = await this.fetchFn(
      `${this.graphUrl}/${encodeURIComponent(input.externalAccountId)}?fields=id,name`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    );
    if (response.ok) {
      return { status: ChannelStatus.Connected, errorCode: null };
    }
    const code = metaErrorCode(await response.json().catch(() => null));
    return {
      status: ChannelStatus.NeedsAttention,
      errorCode: code === null ? `HTTP_${String(response.status)}` : `META_${String(code)}`,
    };
  }

  /** Downloads a Messenger attachment URL strictly from allowlisted Meta CDN hosts. */
  async fetchMedia(input: FetchMediaInput): Promise<FetchMediaResult> {
    const accessToken = input.credentials.accessToken;
    if (!accessToken) {
      return { outcome: 'failed', errorCode: 'MISSING_CREDENTIALS' };
    }
    const url = isAllowedMetaMediaUrl(input.mediaId);
    if (!url) {
      return { outcome: 'failed', errorCode: 'MEDIA_URL_REJECTED' };
    }

    try {
      const download = await this.fetchFn(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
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
        contentType: download.headers.get('content-type') ?? 'application/octet-stream',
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
      const entry = asRecord(rawEntry);
      const pageId = asString(entry?.id);
      if (!entry || !pageId || !Array.isArray(entry.messaging)) {
        throw new InvalidChannelPayloadError(this.kind);
      }
      for (const rawItem of entry.messaging) {
        events.push(...this.parseMessagingItem(rawItem, pageId));
      }
    }
    return events;
  }

  private parseMessagingItem(rawItem: unknown, pageId: string): NormalizedEvent[] {
    const item = asRecord(rawItem);
    const senderId = asString(asRecord(item?.sender)?.id);
    const recipientId = asString(asRecord(item?.recipient)?.id);
    if (!item || !senderId || !recipientId) {
      throw new InvalidChannelPayloadError(this.kind);
    }

    if (item.message !== undefined) {
      return [
        this.parseMessage(
          item.message,
          pageId,
          senderId,
          recipientId,
          this.parseTimestamp(item.timestamp),
        ),
      ];
    }

    if (item.postback !== undefined) {
      return this.parsePostback(
        item.postback,
        pageId,
        senderId,
        this.parseTimestamp(item.timestamp),
      );
    }

    if (item.delivery !== undefined) {
      return this.parseDelivery(item.delivery, pageId, item.timestamp);
    }

    // Read watermarks and other non-message page events are safely ignored.
    return [];
  }

  private parseMessage(
    rawMessage: unknown,
    pageId: string,
    senderId: string,
    recipientId: string,
    occurredAt: Date,
  ): NormalizedMessageEvent {
    const message = asRecord(rawMessage);
    const mid = asString(message?.mid);
    if (!message || !mid) {
      throw new InvalidChannelPayloadError(this.kind);
    }

    const isEcho = message.is_echo === true;
    const contactId = isEcho ? recipientId : senderId;
    const text = asString(message.text);
    const rawAttachments = asArray(message.attachments);
    const attachments: NormalizedAttachment[] = [];

    for (const rawAtt of rawAttachments) {
      const att = asRecord(rawAtt);
      const rawType = asString(att?.type);
      const payload = asRecord(att?.payload);
      const kind = rawType ? mapAttachmentKind(rawType, payload) : null;
      if (!kind) {
        continue;
      }
      const rawUrl = asString(payload?.url);
      const safeUrl = rawUrl && isAllowedMetaMediaUrl(rawUrl) ? rawUrl : null;
      attachments.push({
        kind,
        mimeType: null,
        externalId: safeUrl,
      });
    }

    let messageType: NormalizedMessageEvent['messageType'] = 'unsupported';
    if (attachments.length > 0) {
      messageType = 'attachment';
    } else if (text !== null) {
      messageType = 'text';
    }

    return {
      kind: 'message',
      provider: this.kind,
      externalEventId: mid,
      externalAccountId: pageId,
      externalMessageId: mid,
      externalConversationId: contactId,
      externalContactId: contactId,
      contactDisplayName: null,
      direction: isEcho ? 'outbound' : 'inbound',
      messageType,
      text,
      attachments,
      occurredAt,
    };
  }

  private parsePostback(
    rawPostback: unknown,
    pageId: string,
    senderId: string,
    occurredAt: Date,
  ): NormalizedMessageEvent[] {
    const postback = asRecord(rawPostback);
    const text = asString(postback?.title) ?? asString(postback?.payload);
    if (!postback || !text) {
      return [];
    }
    const mid = asString(postback.mid) ?? `postback:${senderId}:${String(occurredAt.getTime())}`;
    return [
      {
        kind: 'message',
        provider: this.kind,
        externalEventId: mid,
        externalAccountId: pageId,
        externalMessageId: mid,
        externalConversationId: senderId,
        externalContactId: senderId,
        contactDisplayName: null,
        direction: 'inbound',
        messageType: 'text',
        text,
        attachments: [],
        occurredAt,
      },
    ];
  }

  private parseDelivery(
    rawDelivery: unknown,
    pageId: string,
    rawTimestamp: unknown,
  ): NormalizedStatusEvent[] {
    const delivery = asRecord(rawDelivery);
    if (!delivery) {
      throw new InvalidChannelPayloadError(this.kind);
    }
    const occurredAt = this.parseTimestamp(rawTimestamp ?? delivery.watermark);
    const mids = asArray(delivery.mids)
      .map(asString)
      .filter((mid): mid is string => mid !== null);

    return mids.map((mid) => ({
      kind: 'status',
      provider: this.kind,
      externalEventId: `${mid}:delivered`,
      externalAccountId: pageId,
      externalMessageId: mid,
      status: 'delivered',
      errorCode: null,
      occurredAt,
    }));
  }

  private parseTimestamp(raw: unknown): Date {
    const millis = typeof raw === 'number' || typeof raw === 'string' ? Number(raw) : Number.NaN;
    if (!Number.isFinite(millis) || millis <= 0) {
      throw new InvalidChannelPayloadError(this.kind);
    }
    return new Date(millis);
  }
}
