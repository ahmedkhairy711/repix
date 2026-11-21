import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { runChannelProviderContractSuite } from '../../../../../test/support/channel-provider-contract-suite.js';
import { MessengerProvider } from './messenger.provider.js';

const APP_SECRET = 'test-messenger-secret';
const VERIFY_TOKEN = 'test-messenger-verify-token';
const PAGE_ID = '900000000000001';
const CUSTOMER_PSID = '400000000000001';
const TIMESTAMP_MS = 1_793_527_200_000;

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const MEDIA_URL = 'https://cdn.fbsbx.com/v/t59.2708-21/attachment-image.jpg';
const MEDIA_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);

const graphStub = vi.fn<typeof fetch>((input, init) => {
  const auth = new Headers(init?.headers).get('Authorization');
  const url = input instanceof URL ? input.href : typeof input === 'string' ? input : input.url;
  if (auth === 'Bearer expired-token') {
    return Promise.resolve(
      jsonResponse(401, { error: { code: 190, message: 'Error validating access token' } }),
    );
  }
  if (url === MEDIA_URL) {
    return Promise.resolve(
      new Response(MEDIA_BYTES, { status: 200, headers: { 'Content-Type': 'image/jpeg' } }),
    );
  }
  return Promise.resolve(
    init?.method === 'POST'
      ? jsonResponse(200, { recipient_id: CUSTOMER_PSID, message_id: 'm_sent_1' })
      : jsonResponse(200, { id: PAGE_ID, name: 'Noor Clinic Page' }),
  );
});

function createProvider(fetchFn: typeof fetch = graphStub): MessengerProvider {
  return new MessengerProvider(
    { appSecret: APP_SECRET, verifyToken: VERIFY_TOKEN, graphApiVersion: 'v25.0' },
    fetchFn,
  );
}

function pageWebhook(messaging: Record<string, unknown>[]) {
  return {
    object: 'page',
    entry: [
      {
        id: PAGE_ID,
        time: TIMESTAMP_MS,
        messaging,
      },
    ],
  };
}

const textPayload = pageWebhook([
  {
    sender: { id: CUSTOMER_PSID },
    recipient: { id: PAGE_ID },
    timestamp: TIMESTAMP_MS,
    message: { mid: 'm_in_1', text: 'hello from messenger' },
  },
]);

runChannelProviderContractSuite({
  name: 'MessengerProvider',
  createProvider: () => createProvider(),
  signedRequest: () => {
    const rawBody = Buffer.from(JSON.stringify(textPayload));
    return {
      rawBody,
      headers: {
        'x-hub-signature-256': `sha256=${createHmac('sha256', APP_SECRET).update(rawBody).digest('hex')}`,
      },
    };
  },
  signatureHeader: 'x-hub-signature-256',
  validSubscriptionQuery: {
    'hub.mode': 'subscribe',
    'hub.verify_token': VERIFY_TOKEN,
    'hub.challenge': 'challenge-messenger-1',
  },
  invalidSubscriptionQuery: {
    'hub.mode': 'subscribe',
    'hub.verify_token': 'wrong-token',
    'hub.challenge': 'challenge-messenger-1',
  },
  subscriptionResponse: 'challenge-messenger-1',
  messagePayload: textPayload,
  unsupportedPayload: pageWebhook([
    {
      sender: { id: CUSTOMER_PSID },
      recipient: { id: PAGE_ID },
      timestamp: TIMESTAMP_MS,
      message: {
        mid: 'm_in_unsupported',
        attachments: [{ type: 'template', payload: { template_type: 'generic' } }],
      },
    },
  ]),
  statusPayload: pageWebhook([
    {
      sender: { id: CUSTOMER_PSID },
      recipient: { id: PAGE_ID },
      timestamp: TIMESTAMP_MS + 1000,
      delivery: { mids: ['m_sent_1'], watermark: TIMESTAMP_MS + 1000 },
    },
  ]),
  malformedPayloads: [
    null,
    'text',
    { object: 'whatsapp_business_account', entry: [] },
    { object: 'page', entry: [{ id: PAGE_ID }] },
  ],
  sendInput: {
    credentials: { accessToken: 'valid-token' },
    externalAccountId: PAGE_ID,
    externalContactId: CUSTOMER_PSID,
    text: 'hello',
    idempotencyKey: 'send-1',
  },
  rejectedSendInput: {
    credentials: { accessToken: 'expired-token' },
    externalAccountId: PAGE_ID,
    externalContactId: CUSTOMER_PSID,
    text: 'hello',
    idempotencyKey: 'send-2',
  },
  mediaInput: {
    credentials: { accessToken: 'valid-token' },
    externalAccountId: PAGE_ID,
    mediaId: MEDIA_URL,
    maxBytes: 1024,
  },
  rejectedMediaInput: {
    credentials: { accessToken: 'expired-token' },
    externalAccountId: PAGE_ID,
    mediaId: MEDIA_URL,
    maxBytes: 1024,
  },
  healthyStatusInput: {
    credentials: { accessToken: 'valid-token' },
    externalAccountId: PAGE_ID,
  },
  unhealthyStatusInput: {
    credentials: { accessToken: 'expired-token' },
    externalAccountId: PAGE_ID,
  },
});

describe('MessengerProvider specifics', () => {
  it('maps inbound text, outbound page echoes, attachments, stickers, postbacks, and delivery receipts', async () => {
    const payload = pageWebhook([
      {
        sender: { id: CUSTOMER_PSID },
        recipient: { id: PAGE_ID },
        timestamp: TIMESTAMP_MS,
        message: { mid: 'm_1', text: 'بكام الكشف؟' },
      },
      {
        sender: { id: PAGE_ID },
        recipient: { id: CUSTOMER_PSID },
        timestamp: TIMESTAMP_MS + 500,
        message: { mid: 'm_echo_1', is_echo: true, text: 'Sent from Meta Business Suite' },
      },
      {
        sender: { id: CUSTOMER_PSID },
        recipient: { id: PAGE_ID },
        timestamp: TIMESTAMP_MS + 1000,
        message: {
          mid: 'm_att_1',
          attachments: [
            { type: 'image', payload: { url: MEDIA_URL } },
            { type: 'image', payload: { url: MEDIA_URL, sticker_id: 369239263222822 } },
            { type: 'file', payload: { url: 'https://scontent.xx.fbcdn.net/doc.pdf' } },
          ],
        },
      },
      {
        sender: { id: CUSTOMER_PSID },
        recipient: { id: PAGE_ID },
        timestamp: TIMESTAMP_MS + 2000,
        postback: { mid: 'm_pb_1', title: 'Book Appointment', payload: 'BOOK_NOW' },
      },
      {
        sender: { id: CUSTOMER_PSID },
        recipient: { id: PAGE_ID },
        timestamp: TIMESTAMP_MS + 3000,
        delivery: { mids: ['m_sent_1'], watermark: TIMESTAMP_MS + 3000 },
      },
    ]);

    const events = await createProvider().parseIncomingEvent(payload);
    expect(events).toHaveLength(5);

    expect(events[0]).toMatchObject({
      kind: 'message',
      provider: 'messenger',
      direction: 'inbound',
      externalAccountId: PAGE_ID,
      externalContactId: CUSTOMER_PSID,
      messageType: 'text',
      text: 'بكام الكشف؟',
      occurredAt: new Date(TIMESTAMP_MS),
    });

    expect(events[1]).toMatchObject({
      kind: 'message',
      direction: 'outbound',
      externalContactId: CUSTOMER_PSID,
      externalConversationId: CUSTOMER_PSID,
      text: 'Sent from Meta Business Suite',
    });

    expect(events[2]).toMatchObject({
      kind: 'message',
      messageType: 'attachment',
      attachments: [
        { kind: 'image', externalId: MEDIA_URL },
        { kind: 'sticker', externalId: MEDIA_URL },
        { kind: 'document', externalId: 'https://scontent.xx.fbcdn.net/doc.pdf' },
      ],
    });

    expect(events[3]).toMatchObject({
      kind: 'message',
      direction: 'inbound',
      messageType: 'text',
      text: 'Book Appointment',
    });

    expect(events[4]).toMatchObject({
      kind: 'status',
      externalEventId: 'm_sent_1:delivered',
      externalMessageId: 'm_sent_1',
      status: 'delivered',
    });
  });

  it('sends official RESPONSE payload with Bearer auth header and classifies Meta errors', async () => {
    const fetchFn = vi.fn<typeof fetch>(() =>
      Promise.resolve(jsonResponse(200, { recipient_id: CUSTOMER_PSID, message_id: 'm_out_1' })),
    );
    const sendInput = {
      credentials: { accessToken: 'page-secret-token' },
      externalAccountId: PAGE_ID,
      externalContactId: CUSTOMER_PSID,
      text: 'Hello from Repix!',
      idempotencyKey: 'idem-1',
    };

    const result = await createProvider(fetchFn).sendTextMessage(sendInput);
    expect(result).toEqual({ outcome: 'sent', externalMessageId: 'm_out_1' });

    const [url, init] = fetchFn.mock.calls[0] ?? [];
    const body = typeof init?.body === 'string' ? init.body : '';
    expect(url).toBe(`https://graph.facebook.com/v25.0/${PAGE_ID}/messages`);
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer page-secret-token');
    expect(JSON.parse(body)).toEqual({
      messaging_type: 'RESPONSE',
      recipient: { id: CUSTOMER_PSID },
      message: { text: 'Hello from Repix!' },
    });
    expect(body).not.toContain('page-secret-token');

    const outsideWindow = createProvider(() =>
      Promise.resolve(jsonResponse(400, { error: { code: 10, message: 'Outside 24h window' } })),
    );
    await expect(outsideWindow.sendTextMessage(sendInput)).resolves.toEqual({
      outcome: 'failed',
      retryable: false,
      errorCode: 'META_10',
    });

    const rateLimited = createProvider(() =>
      Promise.resolve(jsonResponse(429, { error: { code: 613, message: 'Calls rate limited' } })),
    );
    await expect(rateLimited.sendTextMessage(sendInput)).resolves.toEqual({
      outcome: 'failed',
      retryable: true,
      errorCode: 'META_613',
    });
  });

  it('blocks non-Meta media hosts (SSRF) and oversized downloads', async () => {
    const provider = createProvider();

    await expect(
      provider.fetchMedia({
        credentials: { accessToken: 'valid-token' },
        externalAccountId: PAGE_ID,
        mediaId: 'https://169.254.169.254/latest/meta-data',
        maxBytes: 1024,
      }),
    ).resolves.toEqual({ outcome: 'failed', errorCode: 'MEDIA_URL_REJECTED' });

    const tooLarge = createProvider(() =>
      Promise.resolve(
        new Response(Buffer.alloc(2048), {
          status: 200,
          headers: { 'Content-Type': 'image/jpeg', 'Content-Length': '2048' },
        }),
      ),
    );
    await expect(
      tooLarge.fetchMedia({
        credentials: { accessToken: 'valid-token' },
        externalAccountId: PAGE_ID,
        mediaId: MEDIA_URL,
        maxBytes: 1024,
      }),
    ).resolves.toEqual({ outcome: 'failed', errorCode: 'MEDIA_TOO_LARGE' });
  });
});
