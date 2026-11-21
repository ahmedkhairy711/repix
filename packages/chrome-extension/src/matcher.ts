/**
 * Pure domain matching and enterprise policy merging for Repix Chrome/Edge Extension
 * (`024-copilot-enterprise-deployment`).
 */

export interface ExtensionSystemBinding {
  domain: string;
  publicKey: string;
  locale?: 'ar' | 'en';
  theme?: 'light' | 'dark' | 'auto';
  tokenStorageKey?: string;
  authTokenStorageKey?: string;
}

export interface ExtensionPolicyConfig {
  widgetBaseUrl: string;
  apiBaseUrl: string;
  systems: ExtensionSystemBinding[];
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

export function isAllowedServiceUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') {
      return true;
    }
    return (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    );
  } catch {
    return false;
  }
}

export function normalizeDomainPattern(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) {
    return null;
  }
  // Strip scheme/path if an admin pasted a full URL like `https://crm.company.com/dashboard` or `http://localhost:5173`
  if (trimmed.includes('://')) {
    try {
      const parsed = new URL(trimmed);
      return (parsed.port ? parsed.host : parsed.hostname).toLowerCase();
    } catch {
      return null;
    }
  }
  const hostWithOptionalPort = trimmed.split('/')[0] ?? '';
  if (!hostWithOptionalPort || !/^(\*\.)?[a-z0-9.-]+(:\d{1,5})?$/.test(hostWithOptionalPort)) {
    return null;
  }
  return hostWithOptionalPort;
}

export function hostnameMatchesPattern(hostOrHostname: string, rawPattern: string): boolean {
  const fullHost = hostOrHostname.trim().toLowerCase();
  const hostnameOnly = fullHost.split(':')[0] ?? '';
  const pattern = normalizeDomainPattern(rawPattern);
  if (!hostnameOnly || !pattern) {
    return false;
  }
  if (pattern.includes(':')) {
    return fullHost === pattern;
  }
  if (pattern.startsWith('*.')) {
    const suffix = pattern.slice(2);
    return hostnameOnly === suffix || hostnameOnly.endsWith(`.${suffix}`);
  }
  return hostnameOnly === pattern;
}

export function parsePolicyConfig(
  raw: Record<string, unknown> | null,
): ExtensionPolicyConfig | null {
  if (!raw) {
    return null;
  }
  const widgetBaseUrl = asString(raw.widgetBaseUrl);
  const apiBaseUrl = asString(raw.apiBaseUrl) ?? widgetBaseUrl;
  if (!widgetBaseUrl || !apiBaseUrl) {
    return null;
  }
  if (!isAllowedServiceUrl(widgetBaseUrl) || !isAllowedServiceUrl(apiBaseUrl)) {
    return null;
  }

  const rawSystems = Array.isArray(raw.systems) ? raw.systems : [];
  const systems: ExtensionSystemBinding[] = [];
  for (const entry of rawSystems) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      continue;
    }
    const obj = Object.fromEntries(Object.entries(entry));
    const domain = asString(obj.domain);
    const publicKey = asString(obj.publicKey);
    if (!domain || !publicKey || !normalizeDomainPattern(domain)) {
      continue;
    }
    const locale = obj.locale === 'en' ? 'en' : 'ar';
    const theme =
      obj.theme === 'light' || obj.theme === 'dark' || obj.theme === 'auto' ? obj.theme : 'auto';
    const tokenStorageKey = asString(obj.tokenStorageKey) ?? undefined;
    const authTokenStorageKey = asString(obj.authTokenStorageKey) ?? undefined;
    systems.push({
      domain,
      publicKey,
      locale,
      theme,
      ...(tokenStorageKey ? { tokenStorageKey } : {}),
      ...(authTokenStorageKey ? { authTokenStorageKey } : {}),
    });
  }

  if (systems.length === 0) {
    return null;
  }

  return {
    widgetBaseUrl: widgetBaseUrl.replace(/\/+$/, ''),
    apiBaseUrl: apiBaseUrl.replace(/\/+$/, ''),
    systems,
  };
}

export interface ResolvedHostInjection {
  widgetBaseUrl: string;
  apiBaseUrl: string;
  binding: ExtensionSystemBinding;
  source: 'managed' | 'sync';
}

/**
 * Resolves whether the current tab hostname should mount Repix Copilot.
 * Enterprise `managed` policy (Google Workspace / Intune) always takes precedence over user `sync`.
 */
export function resolveInjectionForHost(
  hostname: string,
  managedRaw: Record<string, unknown> | null,
  syncRaw: Record<string, unknown> | null,
): ResolvedHostInjection | null {
  const managed = parsePolicyConfig(managedRaw);
  if (managed) {
    const matched = managed.systems.find((sys) => hostnameMatchesPattern(hostname, sys.domain));
    if (matched) {
      return {
        widgetBaseUrl: managed.widgetBaseUrl,
        apiBaseUrl: managed.apiBaseUrl,
        binding: matched,
        source: 'managed',
      };
    }
  }

  const sync = parsePolicyConfig(syncRaw);
  if (sync) {
    const matched = sync.systems.find((sys) => hostnameMatchesPattern(hostname, sys.domain));
    if (matched) {
      return {
        widgetBaseUrl: sync.widgetBaseUrl,
        apiBaseUrl: sync.apiBaseUrl,
        binding: matched,
        source: 'sync',
      };
    }
  }

  return null;
}
