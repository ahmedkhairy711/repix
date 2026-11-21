import { useCallback, useEffect, useState } from 'react';

export type CopilotThemePreference = 'auto' | 'light' | 'dark';

const THEME_STORAGE_KEY = 'repix_copilot_theme_mode';

function readStoredPreference(): CopilotThemePreference {
  if (typeof window === 'undefined') {
    return 'auto';
  }
  const params = new URLSearchParams(window.location.search);
  const queryTheme = params.get('theme');
  if (queryTheme === 'light' || queryTheme === 'dark' || queryTheme === 'auto') {
    return queryTheme;
  }
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'auto') {
      return stored;
    }
  } catch {
    // Ignore storage errors in sandboxed iframes
  }
  return 'auto';
}

function detectSystemDark(): boolean {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

export interface CopilotThemeState {
  preference: CopilotThemePreference;
  resolvedTheme: 'light' | 'dark';
  isDarkTheme: boolean;
  cycleTheme: () => void;
}

/**
 * Manages Light / Dark / Auto theme inside the Embedded Copilot Widget.
 * - `'auto'` automatically mirrors the Host CRM theme (or OS `prefers-color-scheme: dark`).
 * - Clicking the theme toggle immediately flips the visible theme and cycles through `'auto'` so the user has full control.
 */
export function useCopilotTheme(
  hostTheme: 'light' | 'dark' | undefined,
  onResolvedThemeChange?: (theme: 'light' | 'dark') => void,
): CopilotThemeState {
  const [preference, setPreference] = useState<CopilotThemePreference>(() =>
    readStoredPreference(),
  );
  const [systemDark, setSystemDark] = useState<boolean>(() => detectSystemDark());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event: MediaQueryListEvent): void => {
      setSystemDark(event.matches);
    };
    mql.addEventListener?.('change', onChange);
    return () => {
      mql.removeEventListener?.('change', onChange);
    };
  }, []);

  const autoResolved: 'light' | 'dark' = hostTheme ?? (systemDark ? 'dark' : 'light');
  const resolvedTheme: 'light' | 'dark' = preference === 'auto' ? autoResolved : preference;

  useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');
    document.documentElement.style.colorScheme = resolvedTheme;
    onResolvedThemeChange?.(resolvedTheme);
  }, [onResolvedThemeChange, resolvedTheme]);

  const cycleTheme = useCallback((): void => {
    setPreference((prev) => {
      let next: CopilotThemePreference;
      if (prev === 'auto') {
        next = autoResolved === 'dark' ? 'light' : 'dark';
      } else if (prev === (autoResolved === 'dark' ? 'light' : 'dark')) {
        next = autoResolved;
      } else {
        next = 'auto';
      }
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, [autoResolved]);

  return {
    preference,
    resolvedTheme,
    isDarkTheme: resolvedTheme === 'dark',
    cycleTheme,
  };
}
