export type HapticPattern = 'tap' | 'selection' | 'success' | 'warning' | 'error';

const PATTERNS: Record<HapticPattern, number | number[]> = {
  tap: 8,
  selection: 5,
  success: [10, 50, 16],
  warning: [18, 40, 18],
  error: [28, 40, 28, 40, 28],
};

/**
 * Vibrates on devices that support it (Android browsers). iOS Safari and desktops
 * have no web vibration, so the call is a silent no-op and visual feedback carries the UI.
 */
export function haptic(pattern: HapticPattern): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return false;
  }
  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return false;
  }
  try {
    return navigator.vibrate(PATTERNS[pattern]);
  } catch {
    return false;
  }
}
