import { ActionHttpMethod, type RequestFieldMappingDto } from '@repix/contracts';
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

export interface ParsedCurlResult {
  action: ParsedOpenApiAction;
  sanitizedHeadersCount: number;
}

/**
 * Shell-like tokenizer supporting single quotes, double quotes, backslash escapes,
 * and multiline `\` continuations (as emitted by Chrome DevTools "Copy as cURL").
 */
function tokenizeShellCommand(raw: string): string[] {
  const normalized = raw.replaceAll(/\\\r?\n/g, ' ').trim();
  const tokens: string[] = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;
  let escaping = false;
  let hasToken = false;

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i] ?? '';
    if (escaping) {
      current += ch;
      escaping = false;
      hasToken = true;
      continue;
    }
    if (inSingle) {
      if (ch === "'") {
        inSingle = false;
      } else {
        current += ch;
      }
      hasToken = true;
      continue;
    }
    if (inDouble) {
      if (ch === '\\') {
        escaping = true;
      } else if (ch === '"') {
        inDouble = false;
      } else {
        current += ch;
      }
      hasToken = true;
      continue;
    }
    if (ch === '\\') {
      escaping = true;
      hasToken = true;
    } else if (ch === "'") {
      inSingle = true;
      hasToken = true;
    } else if (ch === '"') {
      inDouble = true;
      hasToken = true;
    } else if (/\s/.test(ch)) {
      if (hasToken) {
        tokens.push(current);
        current = '';
        hasToken = false;
      }
    } else {
      current += ch;
      hasToken = true;
    }
  }
  if (hasToken) {
    tokens.push(current);
  }
  return tokens;
}

function parseBodyPayload(rawBody: string): Record<string, unknown> | null {
  const trimmed = rawBody.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      return isRecord(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  if (trimmed.includes('=')) {
    const out: Record<string, unknown> = {};
    for (const pair of trimmed.split('&')) {
      const eq = pair.indexOf('=');
      if (eq > 0) {
        const key = decodeURIComponent(pair.slice(0, eq)).trim();
        const val = decodeURIComponent(pair.slice(eq + 1));
        if (key.length > 0) {
          out[key] = val;
        }
      }
    }
    return Object.keys(out).length > 0 ? out : null;
  }
  return null;
}

export function parseCurlCommandToAction(rawCurl: string): ParsedCurlResult {
  const tokens = tokenizeShellCommand(rawCurl);
  if (tokens.length === 0) {
    throw new OpenApiImportError('cURL command is empty');
  }

  let idx = tokens[0]?.toLowerCase() === 'curl' ? 1 : 0;
  let explicitMethod: string | null = null;
  let rawUrl = '';
  let forceGet = false;
  let sanitizedHeadersCount = 0;
  const bodyChunks: string[] = [];

  while (idx < tokens.length) {
    const token = tokens[idx] ?? '';
    if (token === '-X' || token === '--request') {
      explicitMethod = tokens[idx + 1] ?? null;
      idx += 2;
    } else if (token.startsWith('-X') && token.length > 2) {
      explicitMethod = token.slice(2);
      idx += 1;
    } else if (token === '--url') {
      rawUrl = tokens[idx + 1] ?? '';
      idx += 2;
    } else if (token === '-H' || token === '--header' || token === '-b' || token === '--cookie') {
      const headerLine = tokens[idx + 1] ?? '';
      const headerName =
        token === '-b' || token === '--cookie' ? 'cookie' : (headerLine.split(':')[0] ?? '');
      if (isSensitiveHeaderName(headerName)) {
        sanitizedHeadersCount += 1;
      }
      idx += 2;
    } else if (
      token === '-d' ||
      token === '--data' ||
      token === '--data-raw' ||
      token === '--data-binary' ||
      token === '--data-urlencode'
    ) {
      const chunk = tokens[idx + 1];
      if (chunk !== undefined) {
        bodyChunks.push(chunk);
      }
      idx += 2;
    } else if (token === '-G' || token === '--get') {
      forceGet = true;
      idx += 1;
    } else if (token === '-u' || token === '--user') {
      sanitizedHeadersCount += 1;
      idx += 2;
    } else if (!token.startsWith('-') && rawUrl.length === 0) {
      rawUrl = token;
      idx += 1;
    } else {
      idx += 1;
    }
  }

  if (rawUrl.length === 0) {
    throw new OpenApiImportError('Could not find a valid URL in the cURL command');
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(
      rawUrl.startsWith('http')
        ? rawUrl
        : `https://placeholder.local/${rawUrl.replace(/^\/+/, '')}`,
    );
  } catch {
    throw new OpenApiImportError('The URL inside the cURL command is malformed');
  }

  const rawMethod = (
    explicitMethod ?? (bodyChunks.length > 0 && !forceGet ? 'POST' : 'GET')
  ).toLowerCase();
  const httpMethod = SUPPORTED_IMPORT_METHODS[rawMethod] ?? ActionHttpMethod.Get;

  const { pathTemplate, pathParams } = parameterizeConcretePath(parsedUrl.pathname);
  const properties: Record<string, unknown> = {};
  const required: string[] = [];
  const requestMapping: RequestFieldMappingDto[] = [];

  for (const param of pathParams) {
    properties[param] = { type: 'string' };
    required.push(param);
    requestMapping.push({ field: param, location: 'path' });
  }

  for (const key of new Set(parsedUrl.searchParams.keys())) {
    const cleanKey = key.trim();
    if (cleanKey.length === 0 || cleanKey in properties) {
      continue;
    }
    properties[cleanKey] = { type: 'string' };
    requestMapping.push({ field: cleanKey, location: 'query' });
  }

  const bodyObj = bodyChunks.length > 0 ? parseBodyPayload(bodyChunks.join('&')) : null;
  if (bodyObj) {
    for (const [key, val] of Object.entries(bodyObj)) {
      if (key in properties) {
        continue;
      }
      properties[key] = inferSchemaFromJsonValue(val);
      requestMapping.push({ field: key, location: forceGet ? 'query' : 'body' });
    }
  }

  const title = buildHumanTitleFromPath(httpMethod, pathTemplate);
  const slug = toImportSlug(`${httpMethod.toLowerCase()}_${pathTemplate}`);

  return {
    sanitizedHeadersCount,
    action: {
      slug,
      displayNameAr: title,
      displayNameEn: title,
      description: `${httpMethod} ${pathTemplate}`,
      httpMethod,
      pathTemplate,
      inputSchemaJson: {
        type: 'object',
        properties,
        ...(required.length > 0 ? { required } : {}),
      },
      requestMappingJson: requestMapping,
      riskTier: defaultImportRiskTierFor(httpMethod),
      isEnabled: false,
    },
  };
}
