import { OPENAPI_MAX_BYTES } from '@repix/contracts';
import {
  assertSafeEgressUrl,
  SsrfBlockedError,
  type DnsResolverFn,
} from '../action-executor/ssrf-guard.js';
import { OpenApiImportError } from './api-spec-import.shared.js';

const SWAGGER_PROBE_PATHS = [
  '/openapi.json',
  '/swagger.json',
  '/api-docs-json',
  '/docs-json',
  '/v3/api-docs',
] as const;

const FETCH_TIMEOUT_MS = 8_000;

export interface FetchSwaggerSpecOptions {
  specUrl: string;
  /** Optional ephemeral Authorization header; NEVER stored or logged. */
  authHeader?: string;
  isProduction: boolean;
  allowLocalDevEgress: boolean;
  fetchImpl?: typeof fetch;
  dnsResolver?: DnsResolverFn;
}

export interface FetchSwaggerSpecResult {
  resolvedSpecUrl: string;
  specContent: string;
}

function buildCandidateUrls(rawUrl: string): string[] {
  const trimmed = rawUrl.trim();
  const parsed = new URL(trimmed);
  const candidates = [parsed.toString()];

  const lowerPath = parsed.pathname.toLowerCase();
  const looksDirectSpec =
    lowerPath.endsWith('.json') ||
    lowerPath.endsWith('.yaml') ||
    lowerPath.endsWith('.yml') ||
    lowerPath.includes('openapi') ||
    lowerPath.includes('swagger') ||
    lowerPath.includes('api-docs');

  if (!looksDirectSpec) {
    const basePrefix = parsed.pathname.replace(/\/+$/, '');
    for (const suffix of SWAGGER_PROBE_PATHS) {
      candidates.push(`${parsed.origin}${basePrefix}${suffix}`);
      if (basePrefix.length > 0) {
        candidates.push(`${parsed.origin}${suffix}`);
      }
    }
  }

  return [...new Set(candidates)];
}

function looksLikeSpecContent(body: string): boolean {
  const trimmed = body.trim();
  if (trimmed.length === 0 || trimmed.startsWith('<!') || trimmed.startsWith('<html')) {
    return false;
  }
  return (
    trimmed.includes('"openapi"') ||
    trimmed.includes('"swagger"') ||
    trimmed.includes('"paths"') ||
    trimmed.includes('openapi:') ||
    trimmed.includes('swagger:') ||
    trimmed.includes('paths:') ||
    trimmed.includes('"item"')
  );
}

async function tryCandidateUrls(
  candidates: readonly string[],
  index: number,
  options: FetchSwaggerSpecOptions,
  lastError: string | null,
): Promise<FetchSwaggerSpecResult> {
  const candidate = candidates[index];
  if (!candidate) {
    throw new OpenApiImportError(
      lastError ?? 'Could not locate an OpenAPI/Swagger JSON or YAML document at the provided URL',
    );
  }

  try {
    await assertSafeEgressUrl(candidate, {
      requireHttps: options.isProduction,
      allowLocalLoopback: !options.isProduction && options.allowLocalDevEgress,
      ...(options.dnsResolver ? { dnsResolver: options.dnsResolver } : {}),
    });
  } catch (err: unknown) {
    if (err instanceof SsrfBlockedError) {
      throw new OpenApiImportError(`Blocked unsafe URL: ${err.message}`);
    }
    throw new OpenApiImportError('Could not resolve target host for Swagger URL');
  }

  const fetchFn = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const headers: Record<string, string> = {
      Accept: 'application/json, application/yaml, text/yaml, text/plain',
    };
    const trimmedAuth = options.authHeader?.trim();
    if (trimmedAuth && trimmedAuth.length > 0) {
      headers.Authorization = trimmedAuth;
    }

    const res = await fetchFn(candidate, {
      method: 'GET',
      headers,
      redirect: 'error',
      signal: controller.signal,
    });

    if (res.ok) {
      const text = await res.text();
      if (Buffer.byteLength(text, 'utf8') > OPENAPI_MAX_BYTES) {
        throw new OpenApiImportError('Remote API specification exceeds 2 MB size limit');
      }
      if (looksLikeSpecContent(text)) {
        return { resolvedSpecUrl: candidate, specContent: text };
      }
      return tryCandidateUrls(
        candidates,
        index + 1,
        options,
        'Endpoint returned HTML or non-OpenAPI content',
      );
    }

    const statusErr =
      res.status === 401 || res.status === 403
        ? `Remote Swagger URL returned HTTP ${String(res.status)} — provide a temporary Authorization header or upload the spec file directly`
        : `Remote Swagger URL returned HTTP ${String(res.status)}`;
    return tryCandidateUrls(candidates, index + 1, options, statusErr);
  } catch (err: unknown) {
    if (err instanceof OpenApiImportError) {
      throw err;
    }
    const reason =
      err instanceof Error && err.name === 'AbortError'
        ? 'Swagger URL request timed out after 8 seconds'
        : 'Failed to connect to the Swagger URL';
    return tryCandidateUrls(candidates, index + 1, options, reason);
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchSwaggerSpecFromUrl(
  options: FetchSwaggerSpecOptions,
): Promise<FetchSwaggerSpecResult> {
  let candidates: string[];
  try {
    candidates = buildCandidateUrls(options.specUrl);
  } catch {
    throw new OpenApiImportError('Provide a valid http:// or https:// Swagger/OpenAPI URL');
  }
  return tryCandidateUrls(candidates, 0, options, null);
}
