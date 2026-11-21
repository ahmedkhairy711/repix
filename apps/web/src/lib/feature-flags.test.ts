import { describe, expect, it } from 'vitest';
import { isMessagingChannelsEnabled } from './feature-flags';

describe('isMessagingChannelsEnabled', () => {
  it('defaults to true when unset or true, and disables messaging UI when explicitly false', () => {
    expect(isMessagingChannelsEnabled(undefined)).toBe(true);
    expect(isMessagingChannelsEnabled('')).toBe(true);
    expect(isMessagingChannelsEnabled('true')).toBe(true);
    expect(isMessagingChannelsEnabled('false')).toBe(false);
    expect(isMessagingChannelsEnabled(' FALSE ')).toBe(false);
  });
});
