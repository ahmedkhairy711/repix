import { AI_DEFAULT_PROVIDER, AiProviderId } from '@repix/contracts';

export const NodeEnv = {
  Development: 'development',
  Test: 'test',
  Production: 'production',
} as const;
export type NodeEnv = (typeof NodeEnv)[keyof typeof NodeEnv];

export const SessionCookieSameSite = {
  Lax: 'lax',
  None: 'none',
} as const;
export type SessionCookieSameSite =
  (typeof SessionCookieSameSite)[keyof typeof SessionCookieSameSite];

export const CREDENTIALS_KEY_BYTES = 32;

export function parseAiProvider(value: unknown): AiProviderId | null {
  const candidate =
    typeof value === 'string' && value.trim().length > 0 ? value.trim() : AI_DEFAULT_PROVIDER;
  switch (candidate) {
    case AiProviderId.Gemini:
    case AiProviderId.OpenAi:
    case AiProviderId.Anthropic:
    case AiProviderId.OpenAiCompatible:
      return candidate;
    default:
      return null;
  }
}

export function parseNodeEnv(value: unknown): NodeEnv | null {
  const candidate = typeof value === 'string' ? value : NodeEnv.Development;
  switch (candidate) {
    case NodeEnv.Development:
    case NodeEnv.Test:
    case NodeEnv.Production:
      return candidate;
    default:
      return null;
  }
}

export function parseBooleanFlag(value: unknown): boolean {
  return value === true || (typeof value === 'string' && value.trim().toLowerCase() === 'true');
}

export function parseSessionCookieSameSite(value: unknown): SessionCookieSameSite | null {
  const candidate =
    typeof value === 'string' && value.trim().length > 0
      ? value.trim().toLowerCase()
      : SessionCookieSameSite.Lax;
  switch (candidate) {
    case SessionCookieSameSite.Lax:
    case SessionCookieSameSite.None:
      return candidate;
    default:
      return null;
  }
}

export function parseEmailAllowlist(raw: unknown): string[] {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return [];
  }
  const seen = new Set<string>();
  for (const part of raw.split(',')) {
    const email = part.trim().toLowerCase();
    if (email.includes('@')) {
      seen.add(email);
    }
  }
  return [...seen];
}

export function isValidSentryDsn(value: string): boolean {
  try {
    const parsed = new URL(value);
    const projectId = parsed.pathname.replace(/^\/+/, '');
    return parsed.protocol === 'https:' && parsed.username.length > 0 && /^\d+$/.test(projectId);
  } catch {
    return false;
  }
}

export function isPostgresUrl(value: string): boolean {
  return value.startsWith('postgresql://') || value.startsWith('postgres://');
}

export function isHttpUrl(value: string): boolean {
  return value.startsWith('http://') || value.startsWith('https://');
}

export function isBase64Key(value: string): boolean {
  return (
    /^[A-Za-z0-9+/]+={0,2}$/.test(value) &&
    Buffer.from(value, 'base64').length === CREDENTIALS_KEY_BYTES
  );
}
