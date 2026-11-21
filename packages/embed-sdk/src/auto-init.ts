import type { RepixCopilotInitOptions, RepixCopilotInstance } from './loader.js';

function parseLocaleAttr(raw: string | null): 'ar' | 'en' {
  return raw === 'en' ? 'en' : 'ar';
}

function parsePositionAttr(raw: string | null): 'bottom-start' | 'bottom-end' {
  return raw === 'bottom-start' ? 'bottom-start' : 'bottom-end';
}

function parseThemeAttr(raw: string | null): 'light' | 'dark' | 'auto' {
  if (raw === 'light' || raw === 'dark') {
    return raw;
  }
  return 'auto';
}

function resolveScriptOrigin(script: HTMLScriptElement): string | null {
  const src = script.getAttribute('src');
  if (!src) {
    return null;
  }
  try {
    return new URL(src, window.location.href).origin;
  } catch {
    return null;
  }
}

/**
 * Zero-JS declarative bootstrap (`024-copilot-enterprise-deployment`).
 * Allows 1-line `<script src=".../copilot-widget.v1.js" data-repix-key="pk_live_..." defer></script>`
 * deployment across CRM layouts, Google Tag Manager, Nginx/Cloudflare proxies, and Chrome Extension.
 */
export function runAutoInitFromScriptTag(
  initFn: (options: RepixCopilotInitOptions) => RepixCopilotInstance,
  explicitScript?: HTMLScriptElement | null,
): RepixCopilotInstance | null {
  if (typeof document === 'undefined') {
    return null;
  }
  if (document.querySelector('[data-repix-copilot-root="true"]')) {
    return null;
  }

  const current =
    explicitScript ??
    (document.currentScript instanceof HTMLScriptElement ? document.currentScript : null) ??
    document.querySelector<HTMLScriptElement>('script[data-repix-key]');
  if (!current) {
    return null;
  }

  const publicKey = current.getAttribute('data-repix-key')?.trim();
  if (!publicKey) {
    return null;
  }

  const widgetBaseUrl =
    current.getAttribute('data-repix-widget-url')?.trim() ||
    current.getAttribute('data-repix-widget-origin')?.trim() ||
    resolveScriptOrigin(current);
  if (!widgetBaseUrl) {
    return null;
  }

  const apiBaseUrl = current.getAttribute('data-repix-api-url')?.trim() || undefined;
  const accentColor = current.getAttribute('data-repix-accent')?.trim() || undefined;
  const localTokenKey = current.getAttribute('data-repix-token-key')?.trim() || null;
  const localTokenPrefix = current.getAttribute('data-repix-token-prefix')?.trim() || 'Bearer';
  const authTokenKey = current.getAttribute('data-repix-auth-token-key')?.trim() || null;

  const options: RepixCopilotInitOptions = {
    publicKey,
    widgetBaseUrl,
    ...(apiBaseUrl ? { apiBaseUrl } : {}),
    locale: parseLocaleAttr(current.getAttribute('data-repix-locale')),
    position: parsePositionAttr(current.getAttribute('data-repix-position')),
    theme: parseThemeAttr(current.getAttribute('data-repix-theme')),
    ...(accentColor ? { accentColor } : {}),
    ...(localTokenKey
      ? {
          getLocalFetchHeaders: (): Record<string, string> => {
            try {
              const token = window.localStorage.getItem(localTokenKey);
              if (token) {
                return { Authorization: `${localTokenPrefix} ${token}` };
              }
              return {};
            } catch {
              return {};
            }
          },
        }
      : {}),
    ...(authTokenKey
      ? {
          getAuthToken: () => {
            try {
              return window.localStorage.getItem(authTokenKey);
            } catch {
              return null;
            }
          },
        }
      : {}),
  };

  if (!document.body) {
    document.addEventListener(
      'DOMContentLoaded',
      () => {
        if (!document.querySelector('[data-repix-copilot-root="true"]')) {
          initFn(options);
        }
      },
      { once: true },
    );
    return null;
  }

  return initFn(options);
}
