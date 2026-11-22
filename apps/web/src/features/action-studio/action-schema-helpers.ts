import type { RequestFieldMappingDto } from '@repix/contracts';

export type VisualParamType = 'string' | 'number' | 'integer' | 'boolean';
export type VisualParamLocation = 'path' | 'query' | 'body' | 'header';

export interface VisualParamRow {
  id: string;
  name: string;
  type: VisualParamType;
  location: VisualParamLocation;
  required: boolean;
  description: string;
}

export interface ExtractedResponseField {
  key: string;
  sensitive: boolean;
}

export interface ExtractedResponseFieldsResult {
  rootPath: string | null;
  fields: ExtractedResponseField[];
}

const SENSITIVE_FIELD_RE =
  /(?:pass(?:word)?|secret|token|hash|salt|ssn|credit|card|cvv|iban|salary|profit|margin|cost_price|unit_cost|api_key|private_key)/i;

const COMMON_WRAPPER_KEYS = ['data', 'items', 'results', 'records', 'rows'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeParamType(raw: unknown): VisualParamType {
  if (raw === 'number' || raw === 'integer' || raw === 'boolean') {
    return raw;
  }
  return 'string';
}

export function extractVisualParamsFromAction(
  inputSchemaJson: Record<string, unknown>,
  requestMappingJson: RequestFieldMappingDto[] | null,
  pathTemplate: string,
): VisualParamRow[] {
  const properties = isRecord(inputSchemaJson.properties) ? inputSchemaJson.properties : {};
  const requiredSet = new Set(
    Array.isArray(inputSchemaJson.required)
      ? inputSchemaJson.required.filter((item): item is string => typeof item === 'string')
      : [],
  );
  const locationMap = new Map<string, VisualParamLocation>();
  for (const mapping of requestMappingJson ?? []) {
    locationMap.set(mapping.field, mapping.location);
  }

  return Object.entries(properties).map(([name, rawSchema], index) => {
    const schema = isRecord(rawSchema) ? rawSchema : {};
    const inferredLocation: VisualParamLocation =
      locationMap.get(name) ?? (pathTemplate.includes(`{${name}}`) ? 'path' : 'query');
    return {
      id: `param-${String(index)}-${name}`,
      name,
      type: normalizeParamType(schema.type),
      location: inferredLocation,
      required: requiredSet.has(name) || inferredLocation === 'path',
      description: typeof schema.description === 'string' ? schema.description : '',
    };
  });
}

export function buildSchemaAndMappingFromVisualParams(rows: readonly VisualParamRow[]): {
  inputSchemaJson: Record<string, unknown>;
  requestMappingJson: RequestFieldMappingDto[];
} {
  const properties: Record<string, unknown> = {};
  const required: string[] = [];
  const requestMappingJson: RequestFieldMappingDto[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    const name = row.name.trim();
    if (name.length === 0 || seen.has(name)) {
      continue;
    }
    seen.add(name);
    const trimmedDesc = row.description.trim();
    properties[name] = {
      type: row.type,
      ...(trimmedDesc.length > 0 ? { description: trimmedDesc } : {}),
    };
    if (row.required || row.location === 'path') {
      required.push(name);
    }
    requestMappingJson.push({
      field: name,
      location: row.location,
    });
  }

  return {
    inputSchemaJson: {
      type: 'object',
      properties,
      ...(required.length > 0 ? { required } : {}),
    },
    requestMappingJson,
  };
}

/**
 * Inspects a sample CRM JSON response, detects common wrapper root paths (`data`, `items`, etc.),
 * and lists candidate `outputAllowlist` keys with sensitive fields auto-flagged.
 */
export function extractResponseFieldsFromSample(
  rawJson: string,
): ExtractedResponseFieldsResult | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson.trim());
  } catch {
    return null;
  }

  let rootPath: string | null = null;
  let sampleObj: Record<string, unknown> | null = null;

  if (Array.isArray(parsed)) {
    sampleObj = parsed.length > 0 && isRecord(parsed[0]) ? parsed[0] : null;
  } else if (isRecord(parsed)) {
    const wrapperKey = COMMON_WRAPPER_KEYS.find((key) => {
      const val = parsed[key];
      return Array.isArray(val) || isRecord(val);
    });
    if (wrapperKey) {
      rootPath = wrapperKey;
      const wrapped = parsed[wrapperKey];
      if (Array.isArray(wrapped)) {
        sampleObj = wrapped.length > 0 && isRecord(wrapped[0]) ? wrapped[0] : null;
      } else if (isRecord(wrapped)) {
        sampleObj = wrapped;
      }
    } else {
      sampleObj = parsed;
    }
  }

  if (!sampleObj) {
    return null;
  }

  const keys = Object.keys(sampleObj);
  if (keys.length === 0) {
    return null;
  }

  return {
    rootPath,
    fields: keys.map((key) => ({
      key,
      sensitive: SENSITIVE_FIELD_RE.test(key),
    })),
  };
}
