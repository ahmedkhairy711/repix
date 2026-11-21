import { ACTION_DEFINITION_LIMIT_PER_SYSTEM, type RequestFieldMappingDto } from '@repix/contracts';
import {
  defaultImportRiskTierFor,
  isRecord,
  OpenApiImportError,
  SUPPORTED_IMPORT_METHODS,
  toImportSlug,
  type ParsedOpenApiAction,
} from './api-spec-import.shared.js';

export function isPostmanCollection(doc: Record<string, unknown>): boolean {
  if (!Array.isArray(doc.item)) {
    return false;
  }
  if (isRecord(doc.info) && typeof doc.info.schema === 'string') {
    return doc.info.schema.includes('getpostman.com') || doc.info.schema.includes('postman');
  }
  return !('openapi' in doc) && !('swagger' in doc);
}

function inferJsonSchemaType(value: unknown): Record<string, unknown> {
  if (typeof value === 'number') {
    return { type: Number.isInteger(value) ? 'integer' : 'number' };
  }
  if (typeof value === 'boolean') {
    return { type: 'boolean' };
  }
  if (Array.isArray(value)) {
    return {
      type: 'array',
      items: value.length > 0 ? inferJsonSchemaType(value[0]) : { type: 'string' },
    };
  }
  if (isRecord(value)) {
    return { type: 'object' };
  }
  return { type: 'string' };
}

function normalizePostmanPath(rawUrl: unknown): {
  pathTemplate: string;
  pathParams: string[];
  queryParams: Array<{ name: string; description?: string }>;
} | null {
  let rawPath = '';
  const queryParams: Array<{ name: string; description?: string }> = [];

  if (typeof rawUrl === 'string') {
    const withoutBase = rawUrl.replace(/^(?:https?:\/\/[^/]+|\{\{[^}]+\}\})/, '');
    const [pathPart, queryPart] = withoutBase.split('?');
    rawPath = pathPart ?? '';
    if (queryPart) {
      for (const pair of queryPart.split('&')) {
        const key = pair.split('=')[0]?.trim();
        if (key) {
          queryParams.push({ name: key });
        }
      }
    }
  } else if (isRecord(rawUrl)) {
    if (Array.isArray(rawUrl.path)) {
      const segments = rawUrl.path.filter(
        (s): s is string => typeof s === 'string' && s.length > 0,
      );
      rawPath = `/${segments.join('/')}`;
    } else if (typeof rawUrl.raw === 'string') {
      const withoutBase = rawUrl.raw.replace(/^(?:https?:\/\/[^/]+|\{\{[^}]+\}\})/, '');
      rawPath = withoutBase.split('?')[0] ?? '';
    }
    if (Array.isArray(rawUrl.query)) {
      for (const q of rawUrl.query) {
        if (
          isRecord(q) &&
          typeof q.key === 'string' &&
          q.key.trim().length > 0 &&
          q.disabled !== true
        ) {
          queryParams.push({
            name: q.key.trim(),
            description: typeof q.description === 'string' ? q.description : undefined,
          });
        }
      }
    }
  }

  const trimmedPath = rawPath.trim();
  if (!trimmedPath) {
    return null;
  }

  const pathParams: string[] = [];
  const normalizedSegments = trimmedPath
    .replace(/^\/+/, '')
    .split('/')
    .filter(Boolean)
    .map((segment) => {
      if (segment.startsWith(':') && segment.length > 1) {
        const paramName = toImportSlug(segment.slice(1));
        if (!pathParams.includes(paramName)) {
          pathParams.push(paramName);
        }
        return `{${paramName}}`;
      }
      const mustache = /^\{\{([a-zA-Z0-9_.-]+)\}\}$/.exec(segment);
      if (mustache?.[1]) {
        const paramName = toImportSlug(mustache[1]);
        if (!pathParams.includes(paramName)) {
          pathParams.push(paramName);
        }
        return `{${paramName}}`;
      }
      const brace = /^\{([a-zA-Z0-9_.-]+)\}$/.exec(segment);
      if (brace?.[1]) {
        const paramName = toImportSlug(brace[1]);
        if (!pathParams.includes(paramName)) {
          pathParams.push(paramName);
        }
        return `{${paramName}}`;
      }
      return segment;
    });

  return {
    pathTemplate: `/${normalizedSegments.join('/')}`,
    pathParams,
    queryParams,
  };
}

function mergePostmanRawJsonBody(
  body: unknown,
  properties: Record<string, unknown>,
  requestMapping: RequestFieldMappingDto[],
): void {
  if (!isRecord(body) || body.mode !== 'raw' || typeof body.raw !== 'string') {
    return;
  }
  try {
    const sampleBody: unknown = JSON.parse(body.raw);
    if (!isRecord(sampleBody)) {
      return;
    }
    for (const [propName, sampleVal] of Object.entries(sampleBody)) {
      if (!(propName in properties)) {
        properties[propName] = inferJsonSchemaType(sampleVal);
        requestMapping.push({ field: propName, location: 'body' });
      }
    }
  } catch {
    // Ignore non-JSON raw body templates
  }
}

export function parsePostmanCollectionToActions(
  doc: Record<string, unknown>,
): ParsedOpenApiAction[] {
  const actions: ParsedOpenApiAction[] = [];
  const usedSlugs = new Set<string>();

  function visitItems(items: unknown[], folderPrefix: string[]): void {
    for (const entry of items) {
      if (!isRecord(entry)) {
        continue;
      }
      const entryName = typeof entry.name === 'string' ? entry.name.trim() : '';
      if (Array.isArray(entry.item)) {
        visitItems(entry.item, entryName ? [...folderPrefix, entryName] : folderPrefix);
        continue;
      }
      if (!isRecord(entry.request)) {
        continue;
      }
      const rawMethod =
        typeof entry.request.method === 'string' ? entry.request.method.toLowerCase() : '';
      const httpMethod = SUPPORTED_IMPORT_METHODS[rawMethod];
      if (!httpMethod) {
        continue;
      }

      if (actions.length >= ACTION_DEFINITION_LIMIT_PER_SYSTEM) {
        throw new OpenApiImportError(
          `Postman Collection exceeds maximum of ${ACTION_DEFINITION_LIMIT_PER_SYSTEM} operations per system`,
        );
      }

      const urlInfo = normalizePostmanPath(entry.request.url);
      if (!urlInfo) {
        continue;
      }

      const rawId = entryName || `${rawMethod}_${urlInfo.pathTemplate}`;
      let slug = toImportSlug(rawId);
      let suffix = 2;
      while (usedSlugs.has(slug)) {
        slug = `${toImportSlug(rawId).slice(0, 68)}_${suffix}`;
        suffix += 1;
      }
      usedSlugs.add(slug);

      const summary = (entryName || `${httpMethod} ${urlInfo.pathTemplate}`).slice(0, 120);
      const rawDesc =
        typeof entry.request.description === 'string' && entry.request.description.trim().length > 0
          ? entry.request.description.trim()
          : folderPrefix.length > 0
            ? `${folderPrefix.join(' / ')}: ${summary}`
            : summary;

      const properties: Record<string, unknown> = {};
      const required: string[] = [];
      const requestMapping: RequestFieldMappingDto[] = [];

      for (const pathParam of urlInfo.pathParams) {
        properties[pathParam] = { type: 'string' };
        required.push(pathParam);
        requestMapping.push({ field: pathParam, location: 'path' });
      }

      for (const q of urlInfo.queryParams) {
        if (!(q.name in properties)) {
          properties[q.name] = {
            type: 'string',
            ...(q.description ? { description: q.description.slice(0, 160) } : {}),
          };
          requestMapping.push({ field: q.name, location: 'query' });
        }
      }

      mergePostmanRawJsonBody(entry.request.body, properties, requestMapping);

      actions.push({
        slug,
        displayNameEn: summary,
        displayNameAr: summary,
        description: rawDesc.slice(0, 1000),
        httpMethod,
        pathTemplate: urlInfo.pathTemplate,
        inputSchemaJson: {
          type: 'object',
          properties,
          ...(required.length > 0 ? { required } : {}),
        },
        requestMappingJson: requestMapping,
        riskTier: defaultImportRiskTierFor(httpMethod),
        isEnabled: false,
      });
    }
  }

  visitItems(Array.isArray(doc.item) ? doc.item : [], []);

  if (actions.length === 0) {
    throw new OpenApiImportError('No supported HTTP requests found in Postman Collection');
  }

  return actions;
}
