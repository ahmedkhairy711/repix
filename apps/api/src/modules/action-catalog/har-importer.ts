import {
  ACTION_DEFINITION_LIMIT_PER_SYSTEM,
  OPENAPI_MAX_BYTES,
  type RequestFieldMappingDto,
} from '@repix/contracts';
import {
  buildHumanTitleFromPath,
  inferSchemaFromJsonValue,
  isSensitiveHeaderName,
  parameterizeConcretePath,
} from './action-noise-filter.js';
import {
  defaultImportRiskTierFor,
  isRecord,
  OpenApiImportError,
  SUPPORTED_IMPORT_METHODS,
  toImportSlug,
  type ParsedOpenApiAction,
} from './api-spec-import.shared.js';

export interface ParsedHarResult {
  actions: ParsedOpenApiAction[];
  sanitizedHeadersCount: number;
}

const IGNORED_MIME_PREFIXES = ['text/html', 'text/css', 'image/', 'font/', 'video/', 'audio/'];
const STATIC_EXT_RE = /\.(?:js|mjs|css|map|png|jpe?g|gif|svg|ico|webp|woff2?|ttf|eot|mp4|mp3)$/i;

export function isHarDocument(doc: Record<string, unknown>): boolean {
  return isRecord(doc.log) && Array.isArray(doc.log.entries);
}

function shouldSkipHarEntry(url: URL, entry: Record<string, unknown>): boolean {
  if (STATIC_EXT_RE.test(url.pathname)) {
    return true;
  }
  const response = isRecord(entry.response) ? entry.response : null;
  const content = response && isRecord(response.content) ? response.content : null;
  const mime = typeof content?.mimeType === 'string' ? content.mimeType.toLowerCase() : '';
  if (
    IGNORED_MIME_PREFIXES.some((prefix) => mime.startsWith(prefix)) ||
    mime.includes('javascript')
  ) {
    return true;
  }
  return false;
}

function countSensitiveHarHeaders(requestObj: Record<string, unknown>): number {
  const headers = Array.isArray(requestObj.headers) ? requestObj.headers : [];
  let count = 0;
  for (const item of headers) {
    if (isRecord(item) && typeof item.name === 'string' && isSensitiveHeaderName(item.name)) {
      count += 1;
    }
  }
  if (Array.isArray(requestObj.cookies) && requestObj.cookies.length > 0) {
    count += requestObj.cookies.length;
  }
  return count;
}

function extractHarJsonBody(requestObj: Record<string, unknown>): Record<string, unknown> | null {
  const postData = isRecord(requestObj.postData) ? requestObj.postData : null;
  if (!postData || typeof postData.text !== 'string') {
    return null;
  }
  const trimmed = postData.text.trim();
  if (!trimmed.startsWith('{')) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function parseHarContentToActions(rawHar: string): ParsedHarResult {
  if (Buffer.byteLength(rawHar, 'utf8') > OPENAPI_MAX_BYTES) {
    throw new OpenApiImportError('HAR file exceeds 2 MB size limit');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawHar.trim());
  } catch {
    throw new OpenApiImportError('Could not parse HAR JSON file');
  }
  if (!isRecord(parsed) || !isRecord(parsed.log) || !Array.isArray(parsed.log.entries)) {
    throw new OpenApiImportError('Invalid HAR file: missing log.entries array');
  }

  const entries: unknown[] = parsed.log.entries;
  const bySignature = new Map<
    string,
    {
      action: ParsedOpenApiAction;
      properties: Record<string, unknown>;
      required: string[];
      mapping: Map<string, RequestFieldMappingDto>;
    }
  >();
  let sanitizedHeadersCount = 0;

  for (const rawEntry of entries) {
    if (!isRecord(rawEntry) || !isRecord(rawEntry.request)) {
      continue;
    }
    const req = rawEntry.request;
    const methodRaw = typeof req.method === 'string' ? req.method.toLowerCase() : '';
    const httpMethod = SUPPORTED_IMPORT_METHODS[methodRaw];
    const urlStr = typeof req.url === 'string' ? req.url : '';
    if (!httpMethod || urlStr.length === 0) {
      continue;
    }

    let url: URL;
    try {
      url = new URL(urlStr);
    } catch {
      continue;
    }
    if (shouldSkipHarEntry(url, rawEntry)) {
      continue;
    }

    sanitizedHeadersCount += countSensitiveHarHeaders(req);
    const { pathTemplate, pathParams } = parameterizeConcretePath(url.pathname);
    const signature = `${httpMethod}:${pathTemplate}`;

    let bucket = bySignature.get(signature);
    if (!bucket) {
      if (bySignature.size >= ACTION_DEFINITION_LIMIT_PER_SYSTEM) {
        break;
      }
      const title = buildHumanTitleFromPath(httpMethod, pathTemplate);
      const slug = toImportSlug(`${httpMethod.toLowerCase()}_${pathTemplate}`);
      bucket = {
        properties: {},
        required: [],
        mapping: new Map(),
        action: {
          slug,
          displayNameAr: title,
          displayNameEn: title,
          description: `${httpMethod} ${pathTemplate}`,
          httpMethod,
          pathTemplate,
          inputSchemaJson: { type: 'object', properties: {} },
          requestMappingJson: [],
          riskTier: defaultImportRiskTierFor(httpMethod),
          isEnabled: false,
        },
      };
      bySignature.set(signature, bucket);
    }

    for (const param of pathParams) {
      bucket.properties[param] = { type: 'string' };
      if (!bucket.required.includes(param)) {
        bucket.required.push(param);
      }
      bucket.mapping.set(`path:${param}`, { field: param, location: 'path' });
    }

    for (const key of new Set(url.searchParams.keys())) {
      const cleanKey = key.trim();
      if (cleanKey.length === 0 || cleanKey in bucket.properties) {
        continue;
      }
      bucket.properties[cleanKey] = { type: 'string' };
      bucket.mapping.set(`query:${cleanKey}`, { field: cleanKey, location: 'query' });
    }

    const bodyObj = extractHarJsonBody(req);
    if (bodyObj) {
      for (const [key, value] of Object.entries(bodyObj)) {
        if (key in bucket.properties) {
          continue;
        }
        bucket.properties[key] = inferSchemaFromJsonValue(value);
        bucket.mapping.set(`body:${key}`, { field: key, location: 'body' });
      }
    }
  }

  const actions: ParsedOpenApiAction[] = [];
  const usedSlugs = new Set<string>();

  for (const bucket of bySignature.values()) {
    let slug = bucket.action.slug;
    let suffix = 2;
    while (usedSlugs.has(slug)) {
      slug = `${bucket.action.slug}_${String(suffix)}`;
      suffix += 1;
    }
    usedSlugs.add(slug);
    actions.push({
      ...bucket.action,
      slug,
      inputSchemaJson: {
        type: 'object',
        properties: bucket.properties,
        ...(bucket.required.length > 0 ? { required: bucket.required } : {}),
      },
      requestMappingJson: [...bucket.mapping.values()],
    });
  }

  if (actions.length === 0) {
    throw new OpenApiImportError(
      'No API requests were found in the HAR file (static assets and OPTIONS requests are ignored)',
    );
  }

  return { actions, sanitizedHeadersCount };
}
