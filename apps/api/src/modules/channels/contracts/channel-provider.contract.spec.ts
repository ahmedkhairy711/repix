import { createHmac } from 'node:crypto';
import { ChannelProviderKind } from '@repix/contracts';
import { runChannelProviderContractSuite } from '../../../../test/support/channel-provider-contract-suite.js';
import {
  FAKE_SIGNATURE_HEADER,
  FAKE_VERIFY_TOKEN,
  FAKE_WEBHOOK_SECRET,
  FakeChannelProvider,
} from '../../../../test/support/fake-channel-provider.js';

const textPayload = {
  id: 'evt-1',
  account: 'account-1',
  at: '2026-11-01T10:00:00.000Z',
  message: { id: 'msg-1', from: 'contact-1', type: 'text', text: 'hello' },
};

runChannelProviderContractSuite({
  name: 'FakeChannelProvider',
  createProvider: () => new FakeChannelProvider(ChannelProviderKind.WhatsApp),
  signedRequest: () => {
    const rawBody = Buffer.from(JSON.stringify(textPayload));
    return {
      rawBody,
      headers: {
        [FAKE_SIGNATURE_HEADER]: createHmac('sha256', FAKE_WEBHOOK_SECRET)
          .update(rawBody)
          .digest('hex'),
      },
    };
  },
  signatureHeader: FAKE_SIGNATURE_HEADER,
  validSubscriptionQuery: { token: FAKE_VERIFY_TOKEN, challenge: 'challenge-1' },
  invalidSubscriptionQuery: { token: 'wrong', challenge: 'challenge-1' },
  subscriptionResponse: 'challenge-1',
  messagePayload: textPayload,
  unsupportedPayload: {
    ...textPayload,
    id: 'evt-2',
    message: { id: 'msg-2', from: 'contact-1', type: 'sticker' },
  },
  statusPayload: {
    id: 'evt-3',
    account: 'account-1',
    at: '2026-11-01T10:01:00.000Z',
    status: { messageId: 'msg-1', value: 'failed', errorCode: 'E_BLOCKED' },
  },
  malformedPayloads: [null, 'text', { id: 'evt-4' }],
  sendInput: {
    credentials: { accessToken: 'valid-token' },
    externalAccountId: 'account-1',
    externalContactId: 'contact-1',
    text: 'hello',
    idempotencyKey: 'send-1',
  },
  rejectedSendInput: {
    credentials: { accessToken: 'expired-token' },
    externalAccountId: 'account-1',
    externalContactId: 'contact-1',
    text: 'hello',
    idempotencyKey: 'send-2',
  },
  mediaInput: {
    credentials: { accessToken: 'valid-token' },
    externalAccountId: 'account-1',
    mediaId: 'media-1',
    maxBytes: 1024,
  },
  rejectedMediaInput: {
    credentials: { accessToken: 'expired-token' },
    externalAccountId: 'account-1',
    mediaId: 'media-1',
    maxBytes: 1024,
  },
  healthyStatusInput: {
    credentials: { accessToken: 'valid-token' },
    externalAccountId: 'account-1',
  },
  unhealthyStatusInput: {
    credentials: { accessToken: 'expired-token' },
    externalAccountId: 'account-1',
  },
});
