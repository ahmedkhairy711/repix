import { ChannelProviderKind } from '@repix/contracts';
import { FakeChannelProvider } from '../../../test/support/fake-channel-provider.js';
import {
  ChannelProviderRegistry,
  UnsupportedChannelProviderError,
} from './channel-provider.registry.js';

describe('ChannelProviderRegistry', () => {
  it('resolves a registered provider and rejects an unregistered kind', () => {
    const provider = new FakeChannelProvider(ChannelProviderKind.WhatsApp);
    const registry = new ChannelProviderRegistry([provider]);

    expect(registry.get(ChannelProviderKind.WhatsApp)).toBe(provider);
    expect(() => registry.get(ChannelProviderKind.Messenger)).toThrow(
      UnsupportedChannelProviderError,
    );
  });
});
