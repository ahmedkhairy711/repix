const MAX_STRING_LENGTH = 1_000;
const MAX_ARRAY_ITEMS = 50;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Navigates a simple dot path like `$.data.items` or `Data.Records`.
 */
export function getByPath(root: unknown, rawPath: string | null | undefined): unknown {
  if (!rawPath || rawPath.trim().length === 0) {
    return root;
  }
  const normalized = rawPath.trim().replace(/^\$\.?/, '');
  if (normalized.length === 0) {
    return root;
  }
  const segments = normalized.split('.').filter(Boolean);
  let current: unknown = root;
  for (const segment of segments) {
    if (!isRecord(current) || !(segment in current)) {
      return undefined;
    }
    current = current[segment];
  }
  return current;
}

function setByPath(target: Record<string, unknown>, path: string, value: unknown): void {
  const segments = path.split('.').filter(Boolean);
  if (segments.length === 0) {
    return;
  }
  let cursor = target;
  for (let i = 0; i < segments.length - 1; i += 1) {
    const key = segments[i] ?? '';
    const existing = cursor[key];
    if (isRecord(existing)) {
      cursor = existing;
    } else {
      const next: Record<string, unknown> = {};
      cursor[key] = next;
      cursor = next;
    }
  }
  const leaf = segments.at(-1);
  if (leaf !== undefined) {
    cursor[leaf] = sanitizeLeaf(value);
  }
}

function sanitizeLeaf(value: unknown): unknown {
  if (typeof value === 'string') {
    return value.length > MAX_STRING_LENGTH ? `${value.slice(0, MAX_STRING_LENGTH)}…` : value;
  }
  if (typeof value === 'number' || typeof value === 'boolean' || value === null) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, MAX_ARRAY_ITEMS).map((item) => sanitizeLeaf(item));
  }
  if (isRecord(value)) {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      clean[k] = sanitizeLeaf(v);
    }
    return clean;
  }
  return undefined;
}

function projectSingleRecord(
  record: Record<string, unknown>,
  allowlist: readonly string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const rawField of allowlist) {
    const field = rawField.trim().replace(/^\$\.?/, '');
    if (field.length === 0) {
      continue;
    }
    const value = getByPath(record, field);
    if (value !== undefined) {
      setByPath(out, field, value);
    }
  }
  return out;
}

/**
 * Fail-closed output redactor: extracts `responseRootPath` and projects ONLY
 * fields in `outputAllowlist`. An empty allowlist returns `{}` so unreviewed
 * PII/secrets never reach the LLM or audit logs.
 */
export function redactActionResponse(
  rawPayload: unknown,
  outputAllowlist: readonly string[],
  responseRootPath?: string | null,
): unknown {
  if (outputAllowlist.length === 0) {
    return {};
  }

  const root = getByPath(rawPayload, responseRootPath);
  if (Array.isArray(root)) {
    return root
      .slice(0, MAX_ARRAY_ITEMS)
      .filter((item): item is Record<string, unknown> => isRecord(item))
      .map((item) => projectSingleRecord(item, outputAllowlist));
  }
  if (isRecord(root)) {
    return projectSingleRecord(root, outputAllowlist);
  }
  return {};
}

/**
 * Extracts a safe, concise error message from heterogeneous external API errors
 * (Laravel `message`/`errors`, .NET/Spring RFC 7807 `detail`/`title`, custom path).
 */
export function extractExternalErrorMessage(
  rawPayload: unknown,
  errorMessagePath?: string | null,
): string {
  if (errorMessagePath) {
    const extracted = getByPath(rawPayload, errorMessagePath);
    if (typeof extracted === 'string' && extracted.trim().length > 0) {
      return extracted.trim().slice(0, 300);
    }
  }

  if (isRecord(rawPayload)) {
    for (const key of ['message', 'detail', 'title', 'error']) {
      const candidate = rawPayload[key];
      if (typeof candidate === 'string' && candidate.trim().length > 0) {
        return candidate.trim().slice(0, 300);
      }
    }
    if (isRecord(rawPayload.errors)) {
      const firstList = Object.values(rawPayload.errors).find(
        (v) => Array.isArray(v) && typeof v[0] === 'string',
      );
      if (Array.isArray(firstList) && typeof firstList[0] === 'string') {
        return firstList[0].trim().slice(0, 300);
      }
    }
  }

  return 'External system rejected the request';
}
