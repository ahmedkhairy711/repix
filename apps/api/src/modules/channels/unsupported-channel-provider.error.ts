import type { ChannelProviderKind } from '@repix/contracts';

export class UnsupportedChannelProviderError extends Error {
  constructor(kind: ChannelProviderKind) {
    super(`No channel provider is registered for ${kind}`);
    this.name = 'UnsupportedChannelProviderError';
  }
}
