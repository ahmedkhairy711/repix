import type { CopilotLocalFetchEventPayload } from '@repix/contracts';

export interface LocalFetchResult {
  executionId: string;
  ok: boolean;
  httpStatus: number | null;
  redactedData: unknown;
  errorMessage: string | null;
}

const SAFE_RELATIVE_PATH_REGEX = /^\/(?!\/)[^\s\\<>"]*$/;

/**
 * Validates that a Level 1 (`browser_proxy`) fetch path is strictly relative to
 * the host origin (never absolute URLs, protocol-relative URLs, or `..` traversals).
 */
export function assertSafeSameOriginPath(path: string): string {
  const trimmed = path.trim();
  if (!SAFE_RELATIVE_PATH_REGEX.test(trimmed)) {
    throw new Error('Blocked unsafe local fetch path: must start with a single leading slash.');
  }
  if (trimmed.includes('..') || trimmed.includes('://') || trimmed.includes('@')) {
    throw new Error('Blocked unsafe local fetch path: traversal or authority syntax detected.');
  }
  return trimmed;
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined' || !document.cookie) {
    return null;
  }
  const cookies = document.cookie.split(';');
  for (const raw of cookies) {
    const [key, ...rest] = raw.trim().split('=');
    if (key === name) {
      try {
        return decodeURIComponent(rest.join('='));
      } catch {
        return rest.join('=');
      }
    }
  }
  return null;
}

function readMetaCsrfToken(): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const meta = document.querySelector('meta[name="csrf-token"]');
  return meta?.getAttribute('content') ?? null;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractByDotPath(data: unknown, dotPath: string): unknown {
  const parts = dotPath
    .split('.')
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  let current: unknown = data;
  for (const part of parts) {
    if (!isPlainRecord(current) || !(part in current)) {
      return undefined;
    }
    current = current[part];
  }
  return current;
}

function projectRecord(
  record: Record<string, unknown>,
  allowlist: readonly string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of allowlist) {
    const value = field.includes('.') ? extractByDotPath(record, field) : record[field];
    if (value !== undefined) {
      out[field] = value;
    }
  }
  return out;
}

/**
 * Client-side OutputRedactor for Level 1 (`browser_proxy`) mode.
 * Strips every field not listed in `outputAllowlist` BEFORE crossing postMessage.
 */
export function redactLocalResponse(
  rawData: unknown,
  responseRootPath: string | null,
  outputAllowlist: readonly string[],
): unknown {
  const root =
    responseRootPath && responseRootPath.trim().length > 0
      ? extractByDotPath(rawData, responseRootPath)
      : rawData;

  if (outputAllowlist.length === 0) {
    return root ?? null;
  }

  if (Array.isArray(root)) {
    return root.map((item) =>
      isPlainRecord(item) ? projectRecord(item, outputAllowlist) : { value: item },
    );
  }

  if (isPlainRecord(root)) {
    return projectRecord(root, outputAllowlist);
  }

  return root ?? null;
}

function extractSafeErrorMessage(parsed: unknown, status: number): string {
  if (isPlainRecord(parsed)) {
    const firstFieldError = isPlainRecord(parsed.errors)
      ? Object.values(parsed.errors)
          .flatMap((v) => (Array.isArray(v) ? v : [v]))
          .find((v): v is string => typeof v === 'string' && v.trim().length > 0)
      : undefined;
    if (firstFieldError) {
      return firstFieldError.trim().slice(0, 220);
    }
    if (typeof parsed.message === 'string' && parsed.message.trim().length > 0) {
      return parsed.message.trim().slice(0, 220);
    }
    if (typeof parsed.error === 'string' && parsed.error.trim().length > 0) {
      return parsed.error.trim().slice(0, 220);
    }
  }
  return `Host API responded with HTTP ${String(status)}.`;
}

export async function executeLocalFetch(
  instruction: CopilotLocalFetchEventPayload,
  fetchImpl: typeof fetch = globalThis.fetch,
  extraHeaders?: Record<string, string>,
): Promise<LocalFetchResult> {
  try {
    const safePath = assertSafeSameOriginPath(instruction.path);
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(instruction.query)) {
      params.set(key, value);
    }
    const queryString = params.toString();
    const targetUrl = queryString.length > 0 ? `${safePath}?${queryString}` : safePath;

    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...extraHeaders,
      ...instruction.headers,
      'X-Requested-With': 'XMLHttpRequest',
      'X-Repix-Idempotency-Key': instruction.idempotencyKey,
    };

    const isWrite = instruction.method !== 'GET';
    if (isWrite) {
      const xsrfCookie = readCookie('XSRF-TOKEN');
      if (xsrfCookie && !headers['X-XSRF-TOKEN']) {
        headers['X-XSRF-TOKEN'] = xsrfCookie;
      }
      const metaCsrf = readMetaCsrfToken();
      if (metaCsrf && !headers['X-CSRF-TOKEN']) {
        headers['X-CSRF-TOKEN'] = metaCsrf;
      }
      if (instruction.body !== null) {
        headers['Content-Type'] = 'application/json';
      }
    }

    const response = await fetchImpl(targetUrl, {
      method: instruction.method,
      headers,
      credentials: 'same-origin',
      body: isWrite && instruction.body !== null ? JSON.stringify(instruction.body) : undefined,
    });

    const contentType = response.headers.get('content-type') ?? '';
    let parsed: unknown = null;
    if (contentType.includes('application/json')) {
      parsed = await response.json();
    } else {
      const text = await response.text();
      parsed = text.length > 0 ? { text: text.slice(0, 500) } : null;
    }

    if (!response.ok) {
      return {
        executionId: instruction.executionId,
        ok: false,
        httpStatus: response.status,
        redactedData: null,
        errorMessage: extractSafeErrorMessage(parsed, response.status),
      };
    }

    const redacted = redactLocalResponse(
      parsed,
      instruction.responseRootPath,
      instruction.outputAllowlist,
    );

    return {
      executionId: instruction.executionId,
      ok: true,
      httpStatus: response.status,
      redactedData: redacted,
      errorMessage: null,
    };
  } catch (err: unknown) {
    return {
      executionId: instruction.executionId,
      ok: false,
      httpStatus: null,
      redactedData: null,
      errorMessage: err instanceof Error ? err.message : 'Local fetch execution failed.',
    };
  }
}
