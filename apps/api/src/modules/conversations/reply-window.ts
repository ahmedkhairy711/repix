import type { ChannelProviderKind } from '@repix/contracts';

const HOUR_MS = 60 * 60 * 1000;

/**
 * How long after the customer's last message free text may be sent.
 * Both WhatsApp Cloud API and Meta Messenger Platform (`messaging_type: "RESPONSE"`)
 * enforce a 24-hour standard messaging window.
 */
const REPLY_WINDOW_MS: Record<ChannelProviderKind, number | null> = {
  whatsapp: 24 * HOUR_MS,
  messenger: 24 * HOUR_MS,
};

export interface ReplyWindow {
  closesAt: Date | null;
  open: boolean;
}

export function replyWindow(
  provider: ChannelProviderKind,
  lastInboundAt: Date | null,
  now: Date = new Date(),
): ReplyWindow {
  const length = REPLY_WINDOW_MS[provider];
  if (length === null) {
    return { closesAt: null, open: true };
  }
  if (!lastInboundAt) {
    return { closesAt: null, open: false };
  }
  const closesAt = new Date(lastInboundAt.getTime() + length);
  return { closesAt, open: closesAt > now };
}
