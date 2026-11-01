import { describe, expect, it } from 'vitest';
import {
  InvalidChannelPayloadError,
  type ChannelProvider,
  type ConnectionStatusInput,
  type FetchMediaInput,
  type SendTextInput,
  type WebhookVerificationInput,
} from '../../src/modules/channels/contracts/channel-provider.js';

export interface ChannelProviderContractFixtures {
  name: string;
  createProvider: () => ChannelProvider;
  signedRequest: () => WebhookVerificationInput;
  signatureHeader: string;
  validSubscriptionQuery: Readonly<Record<string, unknown>>;
  invalidSubscriptionQuery: Readonly<Record<string, unknown>>;
  subscriptionResponse: string;
  /** Must produce exactly one text message event. */
  messagePayload: unknown;
  /** Must produce exactly one message event of an unsupported type. */
  unsupportedPayload: unknown;
  /** Must produce exactly one delivery status event. */
  statusPayload: unknown;
  malformedPayloads: unknown[];
  sendInput: SendTextInput;
  rejectedSendInput: SendTextInput;
  healthyStatusInput: ConnectionStatusInput;
  unhealthyStatusInput: ConnectionStatusInput;
  mediaInput: FetchMediaInput;
  rejectedMediaInput: FetchMediaInput;
}

/** Every channel provider must pass this suite with its own recorded fixtures. */
export function runChannelProviderContractSuite(fixtures: ChannelProviderContractFixtures): void {
  describe(`ChannelProvider contract: ${fixtures.name}`, () => {
    const provider = fixtures.createProvider();

    it('accepts a valid signature over the raw bytes', () => {
      expect(provider.verifyWebhook(fixtures.signedRequest())).toBe(true);
    });

    it('rejects a missing, wrong, or stale signature without throwing', () => {
      const signed = fixtures.signedRequest();

      expect(provider.verifyWebhook({ rawBody: signed.rawBody, headers: {} })).toBe(false);
      expect(
        provider.verifyWebhook({
          rawBody: signed.rawBody,
          headers: { [fixtures.signatureHeader]: 'not-a-signature' },
        }),
      ).toBe(false);
      expect(
        provider.verifyWebhook({
          rawBody: Buffer.concat([signed.rawBody, Buffer.from(' ')]),
          headers: signed.headers,
        }),
      ).toBe(false);
    });

    it('answers a valid subscription check and refuses an invalid one', () => {
      expect(provider.verifySubscription(fixtures.validSubscriptionQuery)).toBe(
        fixtures.subscriptionResponse,
      );
      expect(provider.verifySubscription(fixtures.invalidSubscriptionQuery)).toBeNull();
    });

    it('normalizes a text message with every required field', async () => {
      const events = await provider.parseIncomingEvent(fixtures.messagePayload);

      expect(events).toHaveLength(1);
      const event = events[0];
      expect(event).toMatchObject({
        kind: 'message',
        provider: provider.kind,
        messageType: 'text',
        externalEventId: expect.any(String),
        externalAccountId: expect.any(String),
        externalMessageId: expect.any(String),
        externalConversationId: expect.any(String),
        externalContactId: expect.any(String),
        direction: expect.any(String),
        text: expect.any(String),
        occurredAt: expect.any(Date),
      });
    });

    it('produces the same event ID for a redelivered payload', async () => {
      const first = await provider.parseIncomingEvent(fixtures.messagePayload);
      const second = await provider.parseIncomingEvent(fixtures.messagePayload);

      expect(second[0]?.externalEventId).toBe(first[0]?.externalEventId);
    });

    it('keeps an unsupported message instead of dropping it', async () => {
      const events = await provider.parseIncomingEvent(fixtures.unsupportedPayload);

      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({ kind: 'message', messageType: 'unsupported' });
    });

    it('normalizes a delivery status', async () => {
      const events = await provider.parseIncomingEvent(fixtures.statusPayload);

      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({
        kind: 'status',
        provider: provider.kind,
        externalMessageId: expect.any(String),
        status: expect.any(String),
      });
    });

    it('rejects malformed payloads without echoing their content', async () => {
      const errors = await Promise.all(
        fixtures.malformedPayloads.map((payload) =>
          provider.parseIncomingEvent(payload).catch((error: unknown) => error),
        ),
      );

      for (const error of errors) {
        expect(error).toBeInstanceOf(InvalidChannelPayloadError);
      }
      for (const payload of fixtures.malformedPayloads.filter((item) => typeof item === 'string')) {
        expect(errors.map(String).join()).not.toContain(payload);
      }
    });

    it('returns a typed result for accepted and rejected sends', async () => {
      await expect(provider.sendTextMessage(fixtures.sendInput)).resolves.toMatchObject({
        outcome: 'sent',
        externalMessageId: expect.any(String),
      });
      await expect(provider.sendTextMessage(fixtures.rejectedSendInput)).resolves.toMatchObject({
        outcome: 'failed',
        retryable: expect.any(Boolean),
        errorCode: expect.any(String),
      });
    });

    it('reports healthy and unhealthy connections', async () => {
      await expect(provider.getConnectionStatus(fixtures.healthyStatusInput)).resolves.toEqual({
        status: 'connected',
        errorCode: null,
      });
      await expect(
        provider.getConnectionStatus(fixtures.unhealthyStatusInput),
      ).resolves.toMatchObject({
        status: 'needs_attention',
        errorCode: expect.any(String),
      });
    });

    it('fetches media as bytes and reports a refusal as a result', async () => {
      const fetched = await provider.fetchMedia(fixtures.mediaInput);
      expect(fetched).toMatchObject({ outcome: 'fetched', contentType: expect.any(String) });
      expect(fetched.outcome === 'fetched' && fetched.data.length > 0).toBe(true);

      await expect(provider.fetchMedia(fixtures.rejectedMediaInput)).resolves.toMatchObject({
        outcome: 'failed',
        errorCode: expect.any(String),
      });
      await expect(
        provider.fetchMedia({ ...fixtures.mediaInput, maxBytes: 1 }),
      ).resolves.toMatchObject({ outcome: 'failed' });
    });
  });
}
