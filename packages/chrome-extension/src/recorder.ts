export type RecordedHttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RawCapturedNetworkEvent {
  method: string;
  url: string;
  bodyText?: string | null;
  capturedAt?: string;
}

export interface RecordedActionCapture {
  id: string;
  method: RecordedHttpMethod;
  origin: string;
  pathTemplate: string;
  queryKeys: string[];
  bodyPlaceholder: Record<string, unknown> | null;
  capturedAt: string;
  hitCount: number;
}

const MAX_RECORDED_ENDPOINTS = 100;
const STATIC_ASSET_RE =
  /\.(?:js|mjs|cjs|css|map|png|jpe?g|gif|svg|ico|webp|woff2?|ttf|eot|mp4|mp3|pdf|html?)$/i;
const UUID_SEGMENT_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUMERIC_SEGMENT_RE = /^\d{1,18}$/;
const OBJECT_ID_SEGMENT_RE = /^[0-9a-f]{24}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeMethod(raw: string): RecordedHttpMethod | null {
  switch (raw.trim().toUpperCase()) {
    case 'GET':
      return 'GET';
    case 'POST':
      return 'POST';
    case 'PUT':
      return 'PUT';
    case 'PATCH':
      return 'PATCH';
    case 'DELETE':
      return 'DELETE';
    default:
      return null;
  }
}

function singularize(segment: string): string {
  const clean = segment
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '_')
    .replaceAll(/^_+|_+$/g, '');
  if (clean.endsWith('ies') && clean.length > 4) {
    return `${clean.slice(0, -3)}y`;
  }
  if (clean.endsWith('s') && clean.length > 3 && !clean.endsWith('ss')) {
    return clean.slice(0, -1);
  }
  return clean || 'item';
}

export function parameterizeCapturedPath(pathname: string): string {
  const segments = pathname.replace(/^\/+/, '').split('/').filter(Boolean);
  const used = new Set<string>();
  const normalized = segments.map((seg, index) => {
    if (
      NUMERIC_SEGMENT_RE.test(seg) ||
      UUID_SEGMENT_RE.test(seg) ||
      OBJECT_ID_SEGMENT_RE.test(seg)
    ) {
      const prev = index > 0 ? segments[index - 1] : undefined;
      const base =
        prev && !/^api$/i.test(prev) && !/^v\d+$/i.test(prev) ? `${singularize(prev)}_id` : 'id';
      let name = base;
      let suffix = 2;
      while (used.has(name)) {
        name = `${base}_${String(suffix)}`;
        suffix += 1;
      }
      used.add(name);
      return `{${name}}`;
    }
    return seg;
  });
  return `/${normalized.join('/')}`;
}

/**
 * Strips ALL concrete values (PII, names, phones, tokens) from a JSON payload,
 * keeping ONLY field names and safe typed placeholders (`""`, `0`, `false`).
 */
export function sanitizeValueToPlaceholder(value: unknown, depth = 0): unknown {
  if (depth > 3) {
    return {};
  }
  if (typeof value === 'number') {
    return Number.isInteger(value) ? 0 : 0.5;
  }
  if (typeof value === 'boolean') {
    return false;
  }
  if (Array.isArray(value)) {
    return value.length > 0 ? [sanitizeValueToPlaceholder(value[0], depth + 1)] : [];
  }
  if (isRecord(value)) {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value)) {
      if (key.trim().length > 0) {
        out[key] = sanitizeValueToPlaceholder(nested, depth + 1);
      }
    }
    return out;
  }
  return '';
}

function parseBodyPlaceholder(bodyText: string | null | undefined): Record<string, unknown> | null {
  if (!bodyText) {
    return null;
  }
  const trimmed = bodyText.trim();
  if (!trimmed.startsWith('{')) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!isRecord(parsed)) {
      return null;
    }
    const sanitized = sanitizeValueToPlaceholder(parsed);
    return isRecord(sanitized) && Object.keys(sanitized).length > 0 ? sanitized : null;
  } catch {
    return null;
  }
}

export function sanitizeCapturedRequest(
  raw: RawCapturedNetworkEvent,
  ignoredOrigins: readonly string[] = [],
): RecordedActionCapture | null {
  const method = normalizeMethod(raw.method);
  if (!method) {
    return null;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(raw.url);
  } catch {
    return null;
  }

  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    return null;
  }

  const normalizedIgnored = ignoredOrigins
    .map((origin) => origin.trim().replace(/\/+$/, '').toLowerCase())
    .filter(Boolean);
  if (normalizedIgnored.includes(parsedUrl.origin.toLowerCase())) {
    return null;
  }

  if (STATIC_ASSET_RE.test(parsedUrl.pathname)) {
    return null;
  }

  const pathTemplate = parameterizeCapturedPath(parsedUrl.pathname);
  const queryKeys = [...new Set([...parsedUrl.searchParams.keys()].map((k) => k.trim()))].filter(
    Boolean,
  );
  const bodyPlaceholder = parseBodyPlaceholder(raw.bodyText);
  const id = `${method}:${parsedUrl.origin}:${pathTemplate}`;

  return {
    id,
    method,
    origin: parsedUrl.origin,
    pathTemplate,
    queryKeys,
    bodyPlaceholder,
    capturedAt: raw.capturedAt ?? new Date().toISOString(),
    hitCount: 1,
  };
}

export function mergeCapturedRequest(
  existing: readonly RecordedActionCapture[],
  incoming: RecordedActionCapture,
): RecordedActionCapture[] {
  const foundIdx = existing.findIndex((item) => item.id === incoming.id);
  if (foundIdx === -1) {
    if (existing.length >= MAX_RECORDED_ENDPOINTS) {
      return [...existing];
    }
    return [...existing, incoming];
  }

  return existing.map((item, idx) => {
    if (idx !== foundIdx) {
      return item;
    }
    const mergedQueryKeys = [...new Set([...item.queryKeys, ...incoming.queryKeys])];
    const mergedBody =
      item.bodyPlaceholder || incoming.bodyPlaceholder
        ? { ...item.bodyPlaceholder, ...incoming.bodyPlaceholder }
        : null;
    return {
      ...item,
      queryKeys: mergedQueryKeys,
      bodyPlaceholder: mergedBody,
      capturedAt: incoming.capturedAt,
      hitCount: item.hitCount + 1,
    };
  });
}

/**
 * Exports deduplicated, PII-free, header-free recorded CRM actions as a standard HAR 1.2 JSON
 * document compatible with Repix Smart Action Discovery (`POST /actions/discovery/preview`).
 */
export function exportRecordedRequestsAsHar(captures: readonly RecordedActionCapture[]): string {
  const entries = captures.map((capture) => {
    const querySuffix =
      capture.queryKeys.length > 0
        ? `?${capture.queryKeys.map((k) => `${encodeURIComponent(k)}=sample`).join('&')}`
        : '';
    return {
      startedDateTime: capture.capturedAt,
      request: {
        method: capture.method,
        url: `${capture.origin}${capture.pathTemplate}${querySuffix}`,
        httpVersion: 'HTTP/1.1',
        headers: [],
        queryString: capture.queryKeys.map((name) => ({ name, value: '' })),
        cookies: [],
        ...(capture.bodyPlaceholder
          ? {
              postData: {
                mimeType: 'application/json',
                text: JSON.stringify(capture.bodyPlaceholder),
              },
            }
          : {}),
      },
      response: {
        status: 200,
        statusText: 'OK',
        httpVersion: 'HTTP/1.1',
        headers: [],
        cookies: [],
        content: {
          size: 0,
          mimeType: 'application/json',
        },
      },
    };
  });

  return JSON.stringify(
    {
      log: {
        version: '1.2',
        creator: {
          name: 'Repix Action Recorder',
          version: '1.0.0',
        },
        entries,
      },
    },
    null,
    2,
  );
}
