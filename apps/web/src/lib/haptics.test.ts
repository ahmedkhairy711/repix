import { afterEach, describe, expect, it, vi } from 'vitest';
import { haptic } from './haptics';

function stubReducedMotion(matches: boolean): void {
  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches }));
}

describe('haptic', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'vibrate');
  });

  it('vibrates with a distinct pattern when the device supports it', () => {
    const vibrate = vi.fn<(pattern: number | number[]) => boolean>().mockReturnValue(true);
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    stubReducedMotion(false);

    expect(haptic('tap')).toBe(true);
    expect(haptic('error')).toBe(true);
    expect(vibrate.mock.calls[0]?.[0]).not.toEqual(vibrate.mock.calls[1]?.[0]);
  });

  it('is a silent no-op on devices without vibration', () => {
    Reflect.deleteProperty(navigator, 'vibrate');
    expect(haptic('success')).toBe(false);
  });

  it('does not vibrate when reduced motion is requested', () => {
    const vibrate = vi.fn<(pattern: number | number[]) => boolean>().mockReturnValue(true);
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    stubReducedMotion(true);

    expect(haptic('success')).toBe(false);
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('swallows browser errors', () => {
    const vibrate = vi.fn<(pattern: number | number[]) => boolean>().mockImplementation(() => {
      throw new Error('blocked');
    });
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    stubReducedMotion(false);

    expect(haptic('tap')).toBe(false);
  });
});
