import { getChromeStorage } from './chrome-api.js';
import { resolveInjectionForHost } from './matcher.js';

async function bootstrapContentScript(): Promise<void> {
  if (document.querySelector('script[data-repix-extension="true"]')) {
    return;
  }
  if (document.querySelector('[data-repix-copilot-root="true"]')) {
    return;
  }

  const storage = getChromeStorage();
  if (!storage) {
    return;
  }

  const [managedRaw, syncRaw] = await Promise.all([
    storage.managed?.get(null).catch(() => null) ?? Promise.resolve(null),
    storage.sync?.get(null).catch(() => null) ?? Promise.resolve(null),
  ]);

  const resolved = resolveInjectionForHost(window.location.host, managedRaw, syncRaw);
  if (!resolved) {
    return;
  }

  const script = document.createElement('script');
  script.src = `${resolved.widgetBaseUrl}/copilot-widget.v1.js`;
  script.defer = true;
  script.setAttribute('data-repix-extension', 'true');
  script.setAttribute('data-repix-key', resolved.binding.publicKey);
  script.setAttribute('data-repix-widget-url', resolved.widgetBaseUrl);
  script.setAttribute('data-repix-api-url', resolved.apiBaseUrl);
  script.setAttribute('data-repix-locale', resolved.binding.locale ?? 'ar');
  script.setAttribute('data-repix-theme', resolved.binding.theme ?? 'auto');
  if (resolved.binding.tokenStorageKey) {
    script.setAttribute('data-repix-token-key', resolved.binding.tokenStorageKey);
  }
  if (resolved.binding.authTokenStorageKey) {
    script.setAttribute('data-repix-auth-token-key', resolved.binding.authTokenStorageKey);
  }

  (document.head ?? document.documentElement).append(script);
}

void bootstrapContentScript();
