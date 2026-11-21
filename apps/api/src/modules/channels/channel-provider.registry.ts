import { Inject, Injectable } from '@nestjs/common';
import type { ChannelProviderKind } from '@repix/contracts';
import type { ChannelProvider } from './contracts/channel-provider.js';
import { UnsupportedChannelProviderError } from './unsupported-channel-provider.error.js';

export { UnsupportedChannelProviderError } from './unsupported-channel-provider.error.js';

export const CHANNEL_PROVIDERS = Symbol('CHANNEL_PROVIDERS');

@Injectable()
export class ChannelProviderRegistry {
  private readonly providers: ReadonlyMap<ChannelProviderKind, ChannelProvider>;

  constructor(@Inject(CHANNEL_PROVIDERS) providers: readonly ChannelProvider[]) {
    this.providers = new Map(providers.map((provider) => [provider.kind, provider]));
  }

  find(kind: ChannelProviderKind): ChannelProvider | null {
    return this.providers.get(kind) ?? null;
  }

  get(kind: ChannelProviderKind): ChannelProvider {
    const provider = this.find(kind);
    if (!provider) {
      throw new UnsupportedChannelProviderError(kind);
    }
    return provider;
  }
}
