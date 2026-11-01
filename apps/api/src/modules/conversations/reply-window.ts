import type { ChannelProviderKind } from '@repix/contracts';

const HOUR_MS = 60 * 60 * 1000;

/**
 * How long after the customer's last message free text may be sent. WhatsApp's 24 hours is
 * confirmed by the `008` POC; Messenger stays unchecked until its own POC.
 */
const REPLY_WINDOW_MS: Record<ChannelProviderKind, number | null> = {
  whatsapp: 24 * HOUR_MS,
  messenger: null,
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
