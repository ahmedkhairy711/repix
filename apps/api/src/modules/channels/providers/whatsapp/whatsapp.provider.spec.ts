import { createHmac } from 'node:crypto';
import { runChannelProviderContractSuite } from '../../../../../test/support/channel-provider-contract-suite.js';
import { WhatsAppProvider } from './whatsapp.provider.js';

const APP_SECRET = 'test-app-secret';
const VERIFY_TOKEN = 'test-verify-token';
const PHONE_NUMBER_ID = '100000000000001';
const CUSTOMER = '200000000001';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Stands in for the Graph API: `valid-token` succeeds, `expired-token` gets code 190. */
const MEDIA_URL = 'https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=media-1';
const MEDIA_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);

const graphStub = vi.fn<typeof fetch>((input, init) => {
  const auth = new Headers(init?.headers).get('Authorization');
  const url = input instanceof URL ? input.href : typeof input === 'string' ? input : input.url;
  if (auth === 'Bearer expired-token') {
    return Promise.resolve(
      jsonResponse(401, { error: { code: 190, message: 'Session has expired' } }),
    );
  }
  if (url === MEDIA_URL) {
    return Promise.resolve(new Response(MEDIA_BYTES, { status: 200 }));
  }
  if (url.includes('/media-1')) {
    return Promise.resolve(
      jsonResponse(200, { url: MEDIA_URL, mime_type: 'image/jpeg', file_size: MEDIA_BYTES.length }),
    );
  }
  return Promise.resolve(
    init?.method === 'POST'
      ? jsonResponse(200, { messages: [{ id: 'wamid.sent' }] })
      : jsonResponse(200, { id: PHONE_NUMBER_ID }),
  );
});

function createProvider(fetchFn: typeof fetch = graphStub): WhatsAppProvider {
  return new WhatsAppProvider(
    { appSecret: APP_SECRET, verifyToken: VERIFY_TOKEN, graphApiVersion: 'v25.0' },
    fetchFn,
  );
}

function webhook(value: Record<string, unknown>, field = 'messages') {
  return {
    object: 'whatsapp_business_account',
    entry: [
      {
        id: '300000000000001',
        changes: [
          {
            field,
            value: {
              messaging_product: 'whatsapp',
              metadata: { display_phone_number: '15550000000', phone_number_id: PHONE_NUMBER_ID },
              ...value,
            },
          },
        ],
      },
    ],
  };
}

const message = (fields: Record<string, unknown>) =>
  webhook({
    contacts: [{ profile: { name: 'Test Customer' }, wa_id: CUSTOMER }],
    messages: [{ from: CUSTOMER, id: 'wamid.in1', timestamp: '1793527200', ...fields }],
  });

const textPayload = message({ type: 'text', text: { body: 'hello' } });
const credentials = (accessToken: string) => ({ accessToken });

runChannelProviderContractSuite({
  name: 'WhatsAppProvider',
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
    'hub.challenge': '1158201444',
  },
  invalidSubscriptionQuery: {
    'hub.mode': 'subscribe',
    'hub.verify_token': 'wrong',
    'hub.challenge': '1158201444',
  },
  subscriptionResponse: '1158201444',
  messagePayload: textPayload,
  unsupportedPayload: message({ id: 'wamid.in2', type: 'reaction', reaction: { emoji: 'x' } }),
  statusPayload: webhook({
    statuses: [
      {
        id: 'wamid.sent',
        status: 'failed',
        timestamp: '1793527260',
        recipient_id: CUSTOMER,
        errors: [{ code: 131047, title: 'Re-engagement message' }],
      },
    ],
  }),
  malformedPayloads: [null, 'text', { object: 'page', entry: [] }, webhook({ metadata: {} })],
  sendInput: {
    credentials: credentials('valid-token'),
    externalAccountId: PHONE_NUMBER_ID,
    externalContactId: CUSTOMER,
    text: 'hello',
    idempotencyKey: 'send-1',
  },
  rejectedSendInput: {
    credentials: credentials('expired-token'),
    externalAccountId: PHONE_NUMBER_ID,
    externalContactId: CUSTOMER,
    text: 'hello',
    idempotencyKey: 'send-2',
  },
  mediaInput: {
    credentials: credentials('valid-token'),
    externalAccountId: PHONE_NUMBER_ID,
    mediaId: 'media-1',
    maxBytes: 1024,
  },
  rejectedMediaInput: {
    credentials: credentials('expired-token'),
    externalAccountId: PHONE_NUMBER_ID,
    mediaId: 'media-1',
    maxBytes: 1024,
  },
  healthyStatusInput: {
    credentials: credentials('valid-token'),
    externalAccountId: PHONE_NUMBER_ID,
  },
  unhealthyStatusInput: {
    credentials: credentials('expired-token'),
    externalAccountId: PHONE_NUMBER_ID,
  },
});

describe('WhatsAppProvider', () => {
  const sendInput = {
    credentials: credentials('valid-token'),
    externalAccountId: PHONE_NUMBER_ID,
    externalContactId: CUSTOMER,
    text: 'hello',
    idempotencyKey: 'send-1',
  };

  it('maps a text message with the sender profile name and time', async () => {
    const [event] = await createProvider().parseIncomingEvent(textPayload);

    expect(event).toEqual({
      kind: 'message',
      provider: 'whatsapp',
      externalEventId: 'wamid.in1',
      externalAccountId: PHONE_NUMBER_ID,
      externalMessageId: 'wamid.in1',
      externalConversationId: CUSTOMER,
      externalContactId: CUSTOMER,
      contactDisplayName: 'Test Customer',
      direction: 'inbound',
      messageType: 'text',
      text: 'hello',
      attachments: [],
      occurredAt: new Date(1_793_527_200_000),
    });
  });

  it('maps media to attachment metadata with its caption', async () => {
    const [event] = await createProvider().parseIncomingEvent(
      message({
        type: 'image',
        image: { id: 'media-1', mime_type: 'image/jpeg', caption: 'price?' },
      }),
    );

    expect(event).toMatchObject({
      messageType: 'attachment',
      text: 'price?',
      attachments: [{ kind: 'image', mimeType: 'image/jpeg', externalId: 'media-1' }],
    });
  });

  it('maps a failed status with its Meta error code', async () => {
    const payload = webhook({
      statuses: [
        {
          id: 'wamid.sent',
          status: 'failed',
          timestamp: '1793527260',
          errors: [{ code: 131047 }],
        },
      ],
    });

    await expect(createProvider().parseIncomingEvent(payload)).resolves.toEqual([
      expect.objectContaining({
        externalEventId: 'wamid.sent:failed',
        status: 'failed',
        errorCode: 'META_131047',
      }),
    ]);
  });

  it('yields every event of a batch, skipping other fields and unknown statuses', async () => {
    const payload = {
      object: 'whatsapp_business_account',
      entry: [
        message({ type: 'text', text: { body: 'one' } }).entry[0],
        webhook({ messages: [] }, 'account_update').entry[0],
        webhook({
          statuses: [
            { id: 'wamid.sent', status: 'delivered', timestamp: '1793527260' },
            { id: 'wamid.sent', status: 'unknown_state', timestamp: '1793527261' },
          ],
        }).entry[0],
      ],
    };

    const events = await createProvider().parseIncomingEvent(payload);

    expect(events.map((event) => event.externalEventId)).toEqual([
      'wamid.in1',
      'wamid.sent:delivered',
    ]);
  });

  it('rejects signatures without the sha256 prefix or with another secret', () => {
    const rawBody = Buffer.from('{}');
    const hex = createHmac('sha256', APP_SECRET).update(rawBody).digest('hex');
    const other = createHmac('sha256', 'other').update(rawBody).digest('hex');
    const provider = createProvider();

    expect(provider.verifyWebhook({ rawBody, headers: { 'x-hub-signature-256': hex } })).toBe(
      false,
    );
    expect(
      provider.verifyWebhook({ rawBody, headers: { 'x-hub-signature-256': `sha256=${other}` } }),
    ).toBe(false);
  });

  it('refuses a subscription check that is not a subscribe request', () => {
    expect(
      createProvider().verifySubscription({
        'hub.mode': 'unsubscribe',
        'hub.verify_token': VERIFY_TOKEN,
        'hub.challenge': '1',
      }),
    ).toBeNull();
  });

  it('sends text to the versioned endpoint with the token only in the header', async () => {
    const fetchFn = vi.fn<typeof fetch>(() =>
      Promise.resolve(jsonResponse(200, { messages: [{ id: 'wamid.sent' }] })),
    );

    await createProvider(fetchFn).sendTextMessage(sendInput);

    const [url, init] = fetchFn.mock.calls[0] ?? [];
    const body = typeof init?.body === 'string' ? init.body : '';
    expect(url).toBe(`https://graph.facebook.com/v25.0/${PHONE_NUMBER_ID}/messages`);
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer valid-token');
    expect(JSON.parse(body)).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: CUSTOMER,
      type: 'text',
      text: { preview_url: false, body: 'hello' },
    });
    expect(body).not.toContain('valid-token');
  });

  it.each([
    ['rate limit status', 429, {}, true, 'HTTP_429'],
    ['server error', 503, {}, true, 'HTTP_503'],
    ['throughput code', 400, { error: { code: 130429 } }, true, 'META_130429'],
    ['outside the 24-hour window', 400, { error: { code: 131047 } }, false, 'META_131047'],
  ])('classifies a %s', async (_label, status, body, retryable, errorCode) => {
    const provider = createProvider(() => Promise.resolve(jsonResponse(status, body)));

    await expect(provider.sendTextMessage(sendInput)).resolves.toEqual({
      outcome: 'failed',
      retryable,
      errorCode,
    });
  });

  it('treats network failures as retryable and missing credentials as permanent', async () => {
    const offline = createProvider(() => Promise.reject(new TypeError('fetch failed')));

    await expect(offline.sendTextMessage(sendInput)).resolves.toEqual({
      outcome: 'failed',
      retryable: true,
      errorCode: 'NETWORK_ERROR',
    });
    await expect(
      createProvider().sendTextMessage({ ...sendInput, credentials: {} }),
    ).resolves.toEqual({ outcome: 'failed', retryable: false, errorCode: 'MISSING_CREDENTIALS' });
  });

  it('downloads media with the token and refuses download hosts outside Meta', async () => {
    const mediaInput = {
      credentials: credentials('valid-token'),
      externalAccountId: PHONE_NUMBER_ID,
      mediaId: 'media-1',
      maxBytes: 1024,
    };
    const fetched = await createProvider().fetchMedia(mediaInput);
    expect(fetched).toEqual({ outcome: 'fetched', contentType: 'image/jpeg', data: MEDIA_BYTES });

    const hostile = createProvider((input) =>
      Promise.resolve(
        (input instanceof URL
          ? input.href
          : typeof input === 'string'
            ? input
            : input.url
        ).includes('graph.facebook.com')
          ? jsonResponse(200, { url: 'https://169.254.169.254/latest', mime_type: 'image/jpeg' })
          : new Response('secret'),
      ),
    );
    await expect(hostile.fetchMedia(mediaInput)).resolves.toEqual({
      outcome: 'failed',
      errorCode: 'MEDIA_URL_REJECTED',
    });

    const tooLarge = createProvider(() =>
      Promise.resolve(
        jsonResponse(200, { url: MEDIA_URL, mime_type: 'image/jpeg', file_size: 5_000 }),
      ),
    );
    await expect(tooLarge.fetchMedia(mediaInput)).resolves.toEqual({
      outcome: 'failed',
      errorCode: 'MEDIA_TOO_LARGE',
    });
  });
});
