import type { ActionHttpMethod } from '@repix/contracts';
import { isRecord, toImportSlug } from './api-spec-import.shared.js';

const SENSITIVE_HEADER_NAMES = new Set([
  'authorization',
  'proxy-authorization',
  'cookie',
  'set-cookie',
  'x-api-key',
  'api-key',
  'apikey',
  'x-auth-token',
  'x-access-token',
  'x-csrf-token',
  'x-xsrf-token',
  'x-repix-signature',
]);

const STATIC_ASSET_RE =
  /\.(?:js|mjs|cjs|css|map|png|jpe?g|gif|svg|ico|webp|woff2?|ttf|eot|mp4|mp3|pdf)$/i;

const AUTH_NOISE_RE =
  /(?:^|\/)(?:auth|login|logout|signin|signout|sign-in|sign-out|register|signup|oauth|sso|token|refresh|forgot-password|reset-password|csrf)(?:\/|$)/i;

const HEALTH_NOISE_RE =
  /(?:^|\/)(?:health|healthz|livez|ready|readyz|metrics|ping|favicon)(?:\/|$)/i;

const UUID_SEGMENT_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUMERIC_SEGMENT_RE = /^\d{1,18}$/;
const OBJECT_ID_SEGMENT_RE = /^[0-9a-f]{24}$/i;

export function isSensitiveHeaderName(name: string): boolean {
  const lower = name.trim().toLowerCase();
  return (
    SENSITIVE_HEADER_NAMES.has(lower) ||
    lower.includes('token') ||
    lower.includes('secret') ||
    lower.includes('password')
  );
}

export function classifyNoisyEndpoint(
  _method: ActionHttpMethod,
  pathTemplate: string,
): { isNoisy: boolean; noiseReason: string | null } {
  const normalized = pathTemplate.trim().toLowerCase();
  if (STATIC_ASSET_RE.test(normalized)) {
    return { isNoisy: true, noiseReason: 'static_asset' };
  }
  if (AUTH_NOISE_RE.test(normalized)) {
    return { isNoisy: true, noiseReason: 'auth_endpoint' };
  }
  if (HEALTH_NOISE_RE.test(normalized)) {
    return { isNoisy: true, noiseReason: 'health_endpoint' };
  }
  return { isNoisy: false, noiseReason: null };
}

function singularizeSegment(segment: string): string {
  const clean = toImportSlug(segment);
  if (clean.endsWith('ies') && clean.length > 4) {
    return `${clean.slice(0, -3)}y`;
  }
  if (clean.endsWith('s') && clean.length > 3 && !clean.endsWith('ss')) {
    return clean.slice(0, -1);
  }
  return clean;
}

/**
 * Replaces concrete numeric IDs, UUIDs, and Mongo ObjectIDs in a captured path with named
 * `{param}` placeholders (e.g. `/api/customers/42/orders` → `/api/customers/{customer_id}/orders`).
 */
export function parameterizeConcretePath(rawPath: string): {
  pathTemplate: string;
  pathParams: string[];
} {
  const segments = rawPath.split('?')[0]?.replace(/^\/+/, '').split('/').filter(Boolean) ?? [];
  const pathParams: string[] = [];

  const normalized = segments.map((segment, index) => {
    const existingBrace = /^\{([a-zA-Z0-9_.-]+)\}$/.exec(segment);
    if (existingBrace?.[1]) {
      const paramName = toImportSlug(existingBrace[1]);
      if (!pathParams.includes(paramName)) {
        pathParams.push(paramName);
      }
      return `{${paramName}}`;
    }

    if (
      NUMERIC_SEGMENT_RE.test(segment) ||
      UUID_SEGMENT_RE.test(segment) ||
      OBJECT_ID_SEGMENT_RE.test(segment)
    ) {
      const prev = index > 0 ? segments[index - 1] : undefined;
      const baseName =
        prev && !/^v\d+$/i.test(prev) && !/^api$/i.test(prev)
          ? `${singularizeSegment(prev)}_id`
          : 'id';
      let paramName = baseName;
      let suffix = 2;
      while (pathParams.includes(paramName)) {
        paramName = `${baseName}_${String(suffix)}`;
        suffix += 1;
      }
      pathParams.push(paramName);
      return `{${paramName}}`;
    }

    return segment;
  });

  return {
    pathTemplate: `/${normalized.join('/')}`,
    pathParams,
  };
}

/**
 * Converts a sample JSON value into a pure JSON Schema object without retaining any sample PII values.
 */
export function inferSchemaFromJsonValue(value: unknown, depth = 0): Record<string, unknown> {
  if (depth > 4) {
    return { type: 'object' };
  }
  if (typeof value === 'number') {
    return { type: Number.isInteger(value) ? 'integer' : 'number' };
  }
  if (typeof value === 'boolean') {
    return { type: 'boolean' };
  }
  if (Array.isArray(value)) {
    return {
      type: 'array',
      items: value.length > 0 ? inferSchemaFromJsonValue(value[0], depth + 1) : { type: 'string' },
    };
  }
  if (isRecord(value)) {
    const properties: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value)) {
      properties[key] = inferSchemaFromJsonValue(nested, depth + 1);
    }
    return { type: 'object', properties };
  }
  return { type: 'string' };
}

export function buildHumanTitleFromPath(method: ActionHttpMethod, pathTemplate: string): string {
  const parts = pathTemplate
    .replace(/^\/+/, '')
    .split('/')
    .filter((seg) => seg.length > 0 && !/^api$/i.test(seg) && !/^v\d+$/i.test(seg))
    .map((seg) => (seg.startsWith('{') ? `by ${seg.slice(1, -1)}` : seg.replaceAll(/[_-]+/g, ' ')));
  const suffix = parts.length > 0 ? parts.join(' ') : 'endpoint';
  return `${method} ${suffix}`.slice(0, 120);
}
