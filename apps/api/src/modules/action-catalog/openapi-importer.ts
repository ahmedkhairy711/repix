import {
  ACTION_DEFINITION_LIMIT_PER_SYSTEM,
  OPENAPI_MAX_BYTES,
  type RequestFieldMappingDto,
} from '@repix/contracts';
import { parse as parseYaml } from 'yaml';
import {
  defaultImportRiskTierFor,
  isRecord,
  OpenApiImportError,
  SUPPORTED_IMPORT_METHODS,
  toImportSlug,
  type ParsedOpenApiAction,
} from './api-spec-import.shared.js';
import { isPostmanCollection, parsePostmanCollectionToActions } from './postman-importer.js';

export { OpenApiImportError };
export type { ParsedOpenApiAction };

/**
 * Resolves local `#/...` OpenAPI refs only (remote refs are refused to avoid SSRF).
 */
function resolveLocalRef(
  doc: Record<string, unknown>,
  node: unknown,
  visited = new Set<string>(),
  depth = 0,
): unknown {
  if (depth > 10 || !isRecord(node)) {
    return node;
  }
  const ref = node.$ref;
  if (typeof ref === 'string') {
    if (!ref.startsWith('#/') || visited.has(ref)) {
      return { type: 'object' };
    }
    const nextVisited = new Set(visited);
    nextVisited.add(ref);
    const segments = ref
      .slice(2)
      .split('/')
      .map((s) => s.replaceAll('~1', '/').replaceAll('~0', '~'));
    let target: unknown = doc;
    for (const seg of segments) {
      if (!isRecord(target) || !(seg in target)) {
        return { type: 'object' };
      }
      target = target[seg];
    }
    return resolveLocalRef(doc, target, nextVisited, depth + 1);
  }

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node)) {
    if (Array.isArray(v)) {
      out[k] = v.map((item) => resolveLocalRef(doc, item, visited, depth + 1));
    } else if (isRecord(v)) {
      out[k] = resolveLocalRef(doc, v, visited, depth + 1);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function parseRawDocument(specContent: string): Record<string, unknown> {
  if (Buffer.byteLength(specContent, 'utf8') > OPENAPI_MAX_BYTES) {
    throw new OpenApiImportError('API specification exceeds 2 MB size limit');
  }
  const trimmed = specContent.trim();
  if (trimmed.length === 0) {
    throw new OpenApiImportError('API specification document is empty');
  }

  let parsed: unknown;
  try {
    parsed = trimmed.startsWith('{') ? JSON.parse(trimmed) : parseYaml(trimmed);
  } catch {
    throw new OpenApiImportError('Could not parse OpenAPI (JSON/YAML) or Postman Collection JSON');
  }

  if (!isRecord(parsed)) {
    throw new OpenApiImportError('Specification root must be a JSON/YAML object');
  }

  return parsed;
}

function mergeOpenApiParams(
  doc: Record<string, unknown>,
  rawParams: unknown[],
  properties: Record<string, unknown>,
  required: string[],
  requestMapping: RequestFieldMappingDto[],
): void {
  for (const rawParam of rawParams) {
    const resolved = resolveLocalRef(doc, rawParam);
    if (!isRecord(resolved)) {
      continue;
    }
    const name = typeof resolved.name === 'string' ? resolved.name : '';
    const location = typeof resolved.in === 'string' ? resolved.in : '';
    if (
      name.length === 0 ||
      (location !== 'path' && location !== 'query' && location !== 'header')
    ) {
      continue;
    }
    const schema = isRecord(resolved.schema)
      ? resolveLocalRef(doc, resolved.schema)
      : { type: 'string' };
    properties[name] = isRecord(schema) ? schema : { type: 'string' };
    if ((resolved.required === true || location === 'path') && !required.includes(name)) {
      required.push(name);
    }
    requestMapping.push({ field: name, location });
  }
}

function mergeOpenApiRequestBody(
  doc: Record<string, unknown>,
  rawRequestBody: unknown,
  properties: Record<string, unknown>,
  required: string[],
  requestMapping: RequestFieldMappingDto[],
): void {
  if (!isRecord(rawRequestBody)) {
    return;
  }
  const resolvedBody = resolveLocalRef(doc, rawRequestBody);
  if (!isRecord(resolvedBody) || !isRecord(resolvedBody.content)) {
    return;
  }
  const jsonContent = resolvedBody.content['application/json'];
  if (!isRecord(jsonContent) || !isRecord(jsonContent.schema)) {
    return;
  }
  const bodySchema = resolveLocalRef(doc, jsonContent.schema);
  if (!isRecord(bodySchema) || !isRecord(bodySchema.properties)) {
    return;
  }
  for (const [propName, propSchema] of Object.entries(bodySchema.properties)) {
    properties[propName] = propSchema;
    requestMapping.push({ field: propName, location: 'body' });
  }
  if (!Array.isArray(bodySchema.required)) {
    return;
  }
  for (const reqField of bodySchema.required) {
    if (typeof reqField === 'string' && !required.includes(reqField)) {
      required.push(reqField);
    }
  }
}

export function parseOpenApiSpecToActions(specContent: string): ParsedOpenApiAction[] {
  const doc = parseRawDocument(specContent);
  if (isPostmanCollection(doc)) {
    return parsePostmanCollectionToActions(doc);
  }

  const version = doc.openapi;
  if (typeof version !== 'string' || !/^3\.(0|1)\./.test(version)) {
    throw new OpenApiImportError(
      'Only OpenAPI 3.0.x/3.1.x specifications and Postman Collection v2.x JSON are supported',
    );
  }

  const paths = doc.paths;
  if (!isRecord(paths) || Object.keys(paths).length === 0) {
    throw new OpenApiImportError('OpenAPI specification must contain at least one path');
  }

  const actions: ParsedOpenApiAction[] = [];
  const usedSlugs = new Set<string>();

  for (const [rawPath, pathItemRaw] of Object.entries(paths)) {
    if (!isRecord(pathItemRaw)) {
      continue;
    }
    const pathParams = Array.isArray(pathItemRaw.parameters) ? pathItemRaw.parameters : [];

    for (const [methodKey, opRaw] of Object.entries(pathItemRaw)) {
      const httpMethod = SUPPORTED_IMPORT_METHODS[methodKey.toLowerCase()];
      if (!httpMethod || !isRecord(opRaw)) {
        continue;
      }

      if (actions.length >= ACTION_DEFINITION_LIMIT_PER_SYSTEM) {
        throw new OpenApiImportError(
          `OpenAPI specification exceeds maximum of ${ACTION_DEFINITION_LIMIT_PER_SYSTEM} operations per system`,
        );
      }

      const rawId =
        typeof opRaw.operationId === 'string' && opRaw.operationId.trim().length > 0
          ? opRaw.operationId
          : `${methodKey}_${rawPath}`;
      let slug = toImportSlug(rawId);
      let suffix = 2;
      while (usedSlugs.has(slug)) {
        slug = `${toImportSlug(rawId).slice(0, 68)}_${suffix}`;
        suffix += 1;
      }
      usedSlugs.add(slug);

      const summary =
        typeof opRaw.summary === 'string' && opRaw.summary.trim().length > 0
          ? opRaw.summary.trim().slice(0, 120)
          : `${httpMethod} ${rawPath}`.slice(0, 120);
      const description =
        typeof opRaw.description === 'string' && opRaw.description.trim().length > 0
          ? opRaw.description.trim().slice(0, 1000)
          : summary;

      const properties: Record<string, unknown> = {};
      const required: string[] = [];
      const requestMapping: RequestFieldMappingDto[] = [];

      const opParams = Array.isArray(opRaw.parameters) ? opRaw.parameters : [];
      mergeOpenApiParams(doc, [...pathParams, ...opParams], properties, required, requestMapping);
      mergeOpenApiRequestBody(doc, opRaw.requestBody, properties, required, requestMapping);

      actions.push({
        slug,
        displayNameEn: summary,
        displayNameAr: summary,
        description,
        httpMethod,
        pathTemplate: rawPath.startsWith('/') ? rawPath : `/${rawPath}`,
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

  if (actions.length === 0) {
    throw new OpenApiImportError('No supported HTTP operations found in OpenAPI specification');
  }

  return actions;
}
