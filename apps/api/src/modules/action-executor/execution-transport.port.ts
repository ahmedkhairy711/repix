import type {
  ActionHttpMethod,
  ExecutionMode,
  RequestFieldMappingDto,
  ServerBoundParamDto,
} from '@repix/contracts';

export interface ExecutionActorContext {
  externalUserId: string;
  email?: string | null;
  roles: string[];
  permissions: string[];
  attributes: Record<string, unknown>;
  approvedByUserId?: string | null;
  /** Level 2 only: ephemeral in-memory Bearer token; NEVER stored or logged. */
  ephemeralUserToken?: string;
}

export interface ExecutionTargetAction {
  slug: string;
  httpMethod: ActionHttpMethod;
  pathTemplate: string;
  requestMapping: RequestFieldMappingDto[] | null;
  serverBoundParams: ServerBoundParamDto[] | null;
  responseRootPath: string | null;
  errorMessagePath: string | null;
  outputAllowlist: string[];
}

export interface ExecutionTargetSystem {
  id: string;
  baseUrl: string;
  allowedDomains: string[];
  executionMode: ExecutionMode;
  identityEndpoint: string | null;
  serviceApiKey: string | null;
  signingSecret: string | null;
}

export interface ActionExecutionCommand {
  executionId: string;
  idempotencyKey: string;
  system: ExecutionTargetSystem;
  action: ExecutionTargetAction;
  actor: ExecutionActorContext;
  /** User/LLM-supplied parameters (server-bound params always overwrite these). */
  params: Record<string, unknown>;
  /**
   * True when executing an already-bound & payloadHash-verified Tier 2 approval
   * on behalf of the original requester (so approver attributes do not overwrite requester bindings).
   */
  paramsAlreadyBound?: boolean;
  timeoutMs?: number;
}

export interface LocalFetchInstruction {
  executionId: string;
  idempotencyKey: string;
  method: ActionHttpMethod;
  path: string;
  query: Record<string, string>;
  headers: Record<string, string>;
  body: Record<string, unknown> | null;
  responseRootPath: string | null;
  outputAllowlist: string[];
  instructionSignature: string;
  expiresAt: string;
}

export type TransportExecutionResult =
  | {
      kind: 'completed';
      ok: boolean;
      httpStatus: number | null;
      redactedData: unknown;
      errorMessage: string | null;
      durationMs: number;
    }
  | {
      kind: 'local_fetch_required';
      instruction: LocalFetchInstruction;
    };

export interface VerifiedPassthroughIdentity {
  externalUserId: string;
  name: string | null;
  email: string | null;
  roles: string[];
  permissions: string[];
  attributes: Record<string, unknown>;
}

/**
 * Resolves `serverBoundParams` strictly from the verified `actor` context,
 * overwriting any user/LLM-supplied argument of the same name.
 */
export function applyServerBoundParams(
  userParams: Record<string, unknown>,
  serverBoundParams: readonly ServerBoundParamDto[] | null,
  actor: ExecutionActorContext,
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...userParams };
  if (!serverBoundParams) {
    return merged;
  }

  for (const binding of serverBoundParams) {
    if (binding.source === 'user.sub') {
      merged[binding.paramName] = actor.externalUserId;
    } else if (binding.source === 'user.email') {
      merged[binding.paramName] = actor.email ?? '';
    } else if (binding.source === 'user.attributes' && binding.attributeKey) {
      merged[binding.paramName] = actor.attributes[binding.attributeKey];
    }
  }
  return merged;
}

export interface BuiltRequestParts {
  resolvedPath: string;
  query: Record<string, string>;
  headers: Record<string, string>;
  body: Record<string, unknown> | null;
}

function toStringValue(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return '';
}

export function buildRequestParts(
  method: ActionHttpMethod,
  pathTemplate: string,
  params: Record<string, unknown>,
  requestMapping: readonly RequestFieldMappingDto[] | null,
  serverBoundParams: readonly ServerBoundParamDto[] | null,
): BuiltRequestParts {
  const locationByField = new Map<
    string,
    { location: 'path' | 'query' | 'header' | 'body'; targetKey: string }
  >();

  for (const map of requestMapping ?? []) {
    locationByField.set(map.field, {
      location: map.location,
      targetKey: map.targetKey ?? map.field,
    });
  }
  for (const bound of serverBoundParams ?? []) {
    locationByField.set(bound.paramName, {
      location: bound.targetLocation,
      targetKey: bound.paramName,
    });
  }

  let resolvedPath = pathTemplate;
  const query: Record<string, string> = {};
  const headers: Record<string, string> = {};
  const body: Record<string, unknown> = {};
  const isReadLike = method === 'GET' || method === 'DELETE';

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) {
      continue;
    }
    const placeholder = `{${key}}`;
    if (resolvedPath.includes(placeholder)) {
      resolvedPath = resolvedPath.replaceAll(placeholder, encodeURIComponent(toStringValue(value)));
      continue;
    }

    const mapped = locationByField.get(key);
    const location = mapped?.location ?? (isReadLike ? 'query' : 'body');
    const targetKey = mapped?.targetKey ?? key;

    if (location === 'path') {
      resolvedPath = resolvedPath.replaceAll(
        `{${targetKey}}`,
        encodeURIComponent(toStringValue(value)),
      );
    } else if (location === 'query') {
      query[targetKey] = toStringValue(value);
    } else if (location === 'header') {
      headers[targetKey] = toStringValue(value);
    } else {
      body[targetKey] = value;
    }
  }

  return {
    resolvedPath: resolvedPath.startsWith('/') ? resolvedPath : `/${resolvedPath}`,
    query,
    headers,
    body: Object.keys(body).length > 0 && method !== 'GET' ? body : null,
  };
}
