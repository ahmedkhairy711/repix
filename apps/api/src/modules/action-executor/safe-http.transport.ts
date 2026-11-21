import { Inject, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ExecutionMode,
  SAFE_EGRESS_DEFAULT_TIMEOUT_MS,
  SAFE_EGRESS_MAX_RESPONSE_BYTES,
} from '@repix/contracts';
import type { Env } from '../../config/env.validation.js';
import { NodeEnv } from '../../config/env.validation.js';
import {
  ActionExecutionCommand,
  applyServerBoundParams,
  buildRequestParts,
  TransportExecutionResult,
  VerifiedPassthroughIdentity,
} from './execution-transport.port.js';
import { buildActAsHeaders } from './hmac-signer.js';
import { extractExternalErrorMessage, redactActionResponse } from './output-redactor.js';
import { assertSafeEgressUrl, type DnsResolverFn, SsrfBlockedError } from './ssrf-guard.js';

export type FetchLike = typeof fetch;

export const SAFE_HTTP_TRANSPORT_DEPS = Symbol('SAFE_HTTP_TRANSPORT_DEPS');

export interface SafeHttpTransportDeps {
  fetchFn?: FetchLike;
  dnsResolver?: DnsResolverFn;
  requireHttps?: boolean;
  allowLocalLoopback?: boolean;
}

async function readLimitedText(response: Response, maxBytes: number): Promise<string> {
  const contentLength = response.headers.get('content-length');
  if (contentLength !== null && Number(contentLength) > maxBytes) {
    throw new Error('External response exceeded maximum allowed size');
  }

  const reader = response.body?.getReader();
  if (!reader) {
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new Error('External response exceeded maximum allowed size');
    }
    return text;
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    // Streaming response chunks sequentially to enforce hard memory cap.
    // oxlint-disable-next-line eslint/no-await-in-loop
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    total += value.byteLength;
    if (total > maxBytes) {
      // oxlint-disable-next-line eslint/no-await-in-loop
      await reader.cancel();
      throw new Error('External response exceeded maximum allowed size');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

function parseJsonSafe(rawText: string): unknown {
  if (rawText.trim().length === 0) {
    return {};
  }
  try {
    return JSON.parse(rawText);
  } catch {
    return { message: rawText.slice(0, 300) };
  }
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

@Injectable()
export class SafeHttpTransport {
  private readonly requireHttps: boolean;
  private readonly allowLocalLoopback: boolean;
  private readonly fetchFn: FetchLike;
  private readonly dnsResolver?: DnsResolverFn;

  constructor(
    @Optional() configService?: ConfigService<Env, true>,
    @Optional() @Inject(SAFE_HTTP_TRANSPORT_DEPS) deps?: SafeHttpTransportDeps,
  ) {
    const isProd = configService
      ? configService.get('NODE_ENV', { infer: true }) === NodeEnv.Production
      : false;
    this.requireHttps = deps?.requireHttps ?? isProd;
    this.allowLocalLoopback =
      deps?.allowLocalLoopback ??
      (!isProd &&
        (configService ? configService.get('ALLOW_LOCAL_DEV_EGRESS', { infer: true }) : false));
    this.fetchFn = deps?.fetchFn ?? fetch;
    this.dnsResolver = deps?.dnsResolver;
  }

  async execute(command: ActionExecutionCommand): Promise<TransportExecutionResult> {
    const startedAt = Date.now();
    const effectiveParams = command.paramsAlreadyBound
      ? command.params
      : applyServerBoundParams(command.params, command.action.serverBoundParams, command.actor);
    const parts = buildRequestParts(
      command.action.httpMethod,
      command.action.pathTemplate,
      effectiveParams,
      command.action.requestMapping,
      command.action.serverBoundParams,
    );

    const base = command.system.baseUrl.replace(/\/+$/, '');
    const targetUrl = new URL(`${base}${parts.resolvedPath}`);
    for (const [k, v] of Object.entries(parts.query)) {
      targetUrl.searchParams.set(k, v);
    }

    try {
      await assertSafeEgressUrl(targetUrl.toString(), {
        requireHttps: this.requireHttps,
        allowLocalLoopback: this.allowLocalLoopback,
        allowedDomains: command.system.allowedDomains,
        ...(this.dnsResolver ? { dnsResolver: this.dnsResolver } : {}),
      });
    } catch (error: unknown) {
      return {
        kind: 'completed',
        ok: false,
        httpStatus: null,
        redactedData: null,
        errorMessage:
          error instanceof SsrfBlockedError ? error.message : 'Outbound request blocked by policy',
        durationMs: Date.now() - startedAt,
      };
    }

    const rawBody = parts.body ? JSON.stringify(parts.body) : '';
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...parts.headers,
    };
    if (parts.body) {
      headers['Content-Type'] = 'application/json';
    }

    if (command.system.executionMode === ExecutionMode.ServerActAs) {
      if (!command.system.serviceApiKey || !command.system.signingSecret) {
        return {
          kind: 'completed',
          ok: false,
          httpStatus: null,
          redactedData: null,
          errorMessage: 'System server_act_as credentials are not configured',
          durationMs: Date.now() - startedAt,
        };
      }
      Object.assign(
        headers,
        buildActAsHeaders({
          serviceApiKey: command.system.serviceApiKey,
          signingSecret: command.system.signingSecret,
          method: command.action.httpMethod,
          path: targetUrl.pathname,
          rawBody,
          actAsUserId: command.actor.externalUserId,
          actAsRoles: command.actor.roles,
          approvedByUserId: command.actor.approvedByUserId,
          idempotencyKey: command.idempotencyKey,
          executionId: command.executionId,
        }),
      );
    } else if (command.system.executionMode === ExecutionMode.UserTokenPassthrough) {
      if (!command.actor.ephemeralUserToken) {
        return {
          kind: 'completed',
          ok: false,
          httpStatus: null,
          redactedData: null,
          errorMessage: 'Missing ephemeral user access token for user_token_passthrough mode',
          durationMs: Date.now() - startedAt,
        };
      }
      headers.Authorization = `Bearer ${command.actor.ephemeralUserToken}`;
      headers['X-Repix-Idempotency-Key'] = command.idempotencyKey;
    }

    try {
      const response = await this.fetchFn(targetUrl.toString(), {
        method: command.action.httpMethod,
        headers,
        ...(rawBody.length > 0 ? { body: rawBody } : {}),
        redirect: 'manual',
        signal: AbortSignal.timeout(command.timeoutMs ?? SAFE_EGRESS_DEFAULT_TIMEOUT_MS),
      });

      if (response.status >= 300 && response.status < 400) {
        return {
          kind: 'completed',
          ok: false,
          httpStatus: response.status,
          redactedData: null,
          errorMessage: 'External system returned a redirect, which is blocked for SSRF safety',
          durationMs: Date.now() - startedAt,
        };
      }

      const rawText = await readLimitedText(response, SAFE_EGRESS_MAX_RESPONSE_BYTES);
      const parsed = parseJsonSafe(rawText);

      if (!response.ok) {
        return {
          kind: 'completed',
          ok: false,
          httpStatus: response.status,
          redactedData: null,
          errorMessage: extractExternalErrorMessage(parsed, command.action.errorMessagePath),
          durationMs: Date.now() - startedAt,
        };
      }

      const redactedData = redactActionResponse(
        parsed,
        command.action.outputAllowlist,
        command.action.responseRootPath,
      );

      return {
        kind: 'completed',
        ok: true,
        httpStatus: response.status,
        redactedData,
        errorMessage: null,
        durationMs: Date.now() - startedAt,
      };
    } catch (error: unknown) {
      return {
        kind: 'completed',
        ok: false,
        httpStatus: null,
        redactedData: null,
        errorMessage:
          error instanceof Error && error.message.includes('maximum allowed size')
            ? error.message
            : 'Failed to reach external system within timeout',
        durationMs: Date.now() - startedAt,
      };
    }
  }

  /**
   * Level 2 (`user_token_passthrough`): verifies employee identity and roles
   * directly against the CRM's configured `identityEndpoint` (e.g. `/api/me`).
   * The user token is never persisted or logged.
   */
  async verifyIdentityWithUserToken(
    system: Pick<
      ActionExecutionCommand['system'],
      'baseUrl' | 'allowedDomains' | 'identityEndpoint'
    >,
    ephemeralUserToken: string,
    timeoutMs = 10_000,
  ): Promise<VerifiedPassthroughIdentity | null> {
    if (!system.identityEndpoint) {
      return null;
    }
    const base = system.baseUrl.replace(/\/+$/, '');
    const endpoint = system.identityEndpoint.startsWith('/')
      ? system.identityEndpoint
      : `/${system.identityEndpoint}`;
    const targetUrl = `${base}${endpoint}`;

    await assertSafeEgressUrl(targetUrl, {
      requireHttps: this.requireHttps,
      allowLocalLoopback: this.allowLocalLoopback,
      allowedDomains: system.allowedDomains,
      ...(this.dnsResolver ? { dnsResolver: this.dnsResolver } : {}),
    });

    const response = await this.fetchFn(targetUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${ephemeralUserToken}`,
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok || (response.status >= 300 && response.status < 400)) {
      return null;
    }

    const rawText = await readLimitedText(response, 256 * 1024);
    const parsed = parseJsonSafe(rawText);
    const root = isRecord(parsed) && isRecord(parsed.data) ? parsed.data : parsed;
    if (!isRecord(root)) {
      return null;
    }

    // Support both flat `{ id, roles, permissions }` and nested `{ user: { id, roles }, permissions }` (e.g. Laravel Sanctum `/api/v1/auth/me`).
    const userObj = isRecord(root.user) ? root.user : root;
    const rawId = userObj.id ?? userObj.sub ?? userObj.user_id ?? root.id ?? root.sub;
    if (typeof rawId !== 'string' && typeof rawId !== 'number') {
      return null;
    }

    const roles = asStringArray(userObj.roles);
    const fallbackRoles = roles.length > 0 ? roles : asStringArray(root.roles);
    const permissions = asStringArray(root.permissions);
    const fallbackPermissions =
      permissions.length > 0 ? permissions : asStringArray(userObj.permissions);

    return {
      externalUserId: String(rawId),
      name:
        typeof userObj.name === 'string'
          ? userObj.name
          : typeof root.name === 'string'
            ? root.name
            : null,
      email:
        typeof userObj.email === 'string'
          ? userObj.email
          : typeof root.email === 'string'
            ? root.email
            : null,
      roles: fallbackRoles,
      permissions: fallbackPermissions,
      attributes: isRecord(userObj.attributes)
        ? userObj.attributes
        : isRecord(root.attributes)
          ? root.attributes
          : {},
    };
  }

  /**
   * Level 3 (`server_act_as`) connection handshake ping used by Action Studio.
   */
  async testServerActAsHandshake(params: {
    baseUrl: string;
    allowedDomains: string[];
    handshakeEndpoint: string;
    serviceApiKey: string;
    signingSecret: string;
    timeoutMs?: number;
  }): Promise<{ ok: boolean; httpStatus: number | null; latencyMs: number; error: string | null }> {
    const startedAt = Date.now();
    const base = params.baseUrl.replace(/\/+$/, '');
    const path = params.handshakeEndpoint.startsWith('/')
      ? params.handshakeEndpoint
      : `/${params.handshakeEndpoint}`;
    const targetUrl = `${base}${path}`;

    try {
      await assertSafeEgressUrl(targetUrl, {
        requireHttps: this.requireHttps,
        allowLocalLoopback: this.allowLocalLoopback,
        allowedDomains: params.allowedDomains,
        ...(this.dnsResolver ? { dnsResolver: this.dnsResolver } : {}),
      });

      const headers = buildActAsHeaders({
        serviceApiKey: params.serviceApiKey,
        signingSecret: params.signingSecret,
        method: 'GET',
        path,
        rawBody: '',
        actAsUserId: 'repix_handshake_probe',
        idempotencyKey: `handshake_${startedAt}`,
      });

      const response = await this.fetchFn(targetUrl, {
        method: 'GET',
        headers: { Accept: 'application/json', ...headers },
        redirect: 'manual',
        signal: AbortSignal.timeout(params.timeoutMs ?? 10_000),
      });

      if (response.status >= 300 && response.status < 400) {
        return {
          ok: false,
          httpStatus: response.status,
          latencyMs: Date.now() - startedAt,
          error: 'Redirects are not permitted on handshake endpoints',
        };
      }

      return {
        ok: response.ok,
        httpStatus: response.status,
        latencyMs: Date.now() - startedAt,
        error: response.ok ? null : `Target responded with HTTP ${response.status}`,
      };
    } catch (error: unknown) {
      return {
        ok: false,
        httpStatus: null,
        latencyMs: Date.now() - startedAt,
        error: error instanceof SsrfBlockedError ? error.message : 'Could not reach handshake URL',
      };
    }
  }
}
