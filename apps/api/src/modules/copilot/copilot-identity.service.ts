import { ForbiddenException, Injectable, Optional, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthErrorCode, CopilotBrowserActorContextDto, ExecutionMode } from '@repix/contracts';
import { jwtVerify } from 'jose';
import { NodeEnv, type Env } from '../../config/env.validation.js';
import type { ExternalSystem } from '../../generated/prisma/client.js';
import { ExternalSystemsService } from '../action-catalog/external-systems.service.js';
import type {
  ExecutionActorContext,
  ExecutionTargetSystem,
} from '../action-executor/execution-transport.port.js';
import { SafeHttpTransport } from '../action-executor/safe-http.transport.js';

export interface VerifiedCopilotContext {
  tenantId: string;
  system: ExternalSystem;
  targetSystem: ExecutionTargetSystem;
  signingSecret: string;
  actor: ExecutionActorContext;
  actorName: string | null;
}

function asStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) {
    return [];
  }
  return val.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
}

function asRecord(val: unknown): Record<string, unknown> {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return Object.fromEntries(Object.entries(val));
  }
  return {};
}

function extractOriginHostname(rawOrigin: string): string | null {
  try {
    const parsed = new URL(rawOrigin);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.hostname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Resolves tenant and verifies end-user identity across all 3 progressive modes:
 * - Level 3 (`server_act_as`): HS256 Host JWT verified with system's decrypted jwtSigningSecret.
 * - Level 2 (`user_token_passthrough`): Ephemeral Bearer token verified via CRM `identityEndpoint`.
 * - Level 1 (`browser_proxy`): Sanitized browser actor context (CRM session cookie enforces server auth).
 */
@Injectable()
export class CopilotIdentityService {
  constructor(
    private readonly externalSystemsService: ExternalSystemsService,
    private readonly safeHttpTransport: SafeHttpTransport,
    @Optional() private readonly configService?: ConfigService<Env, true>,
  ) {}

  async verifyContext(params: {
    publicKey: string;
    identityToken?: string;
    browserActorContext?: CopilotBrowserActorContextDto;
    requestOrigin?: string;
    /**
     * When true and no `identityToken` is supplied (e.g. Chrome Extension or zero-code
     * browser embed on a Level 2/3 system), safely downgrades the turn to Level 1
     * `browser_proxy` with `serviceApiKey: null` so page reading, form fill, KB Q&A,
     * and browser-session local fetches work without exposing server-side credentials.
     */
    allowBrowserSessionFallback?: boolean;
  }): Promise<VerifiedCopilotContext> {
    const resolved = await this.externalSystemsService.resolveByPublicKey(params.publicKey.trim());
    if (!resolved) {
      throw new UnauthorizedException({
        code: AuthErrorCode.Unauthenticated,
        message: 'Unknown or inactive Copilot public key',
      });
    }

    const { tenantId, system, jwtSigningSecret, signingSecret, serviceApiKey } = resolved;
    this.assertAllowedRequestOrigin(params.requestOrigin, system);
    const targetSystem: ExecutionTargetSystem = {
      id: system.id,
      baseUrl: system.baseUrl,
      allowedDomains: system.allowedDomains,
      executionMode: system.executionMode,
      identityEndpoint: system.identityEndpoint,
      serviceApiKey,
      signingSecret,
    };
    const effectiveSigningSecret = signingSecret ?? system.publicKey;

    if (system.executionMode === ExecutionMode.ServerActAs) {
      if (!params.identityToken && params.allowBrowserSessionFallback) {
        return this.buildBrowserProxyFallbackContext(
          tenantId,
          system,
          targetSystem,
          effectiveSigningSecret,
          params.browserActorContext,
        );
      }
      if (!params.identityToken || !jwtSigningSecret) {
        throw new UnauthorizedException({
          code: AuthErrorCode.Unauthenticated,
          message: 'Signed Host JWT is required for server_act_as systems',
        });
      }
      const actorResult = await this.verifyHostJwt(params.identityToken, jwtSigningSecret);
      return {
        tenantId,
        system,
        targetSystem,
        signingSecret: effectiveSigningSecret,
        actor: actorResult.actor,
        actorName: actorResult.name,
      };
    }

    if (system.executionMode === ExecutionMode.UserTokenPassthrough) {
      if (!params.identityToken && params.allowBrowserSessionFallback) {
        return this.buildBrowserProxyFallbackContext(
          tenantId,
          system,
          targetSystem,
          effectiveSigningSecret,
          params.browserActorContext,
        );
      }
      if (!params.identityToken) {
        throw new UnauthorizedException({
          code: AuthErrorCode.Unauthenticated,
          message: 'User access token is required for user_token_passthrough systems',
        });
      }
      const verified = await this.safeHttpTransport.verifyIdentityWithUserToken(
        targetSystem,
        params.identityToken,
      );
      if (!verified) {
        throw new UnauthorizedException({
          code: AuthErrorCode.Unauthenticated,
          message: 'External system rejected user access token',
        });
      }
      return {
        tenantId,
        system,
        targetSystem,
        signingSecret: effectiveSigningSecret,
        actor: {
          externalUserId: verified.externalUserId,
          email: verified.email,
          roles: verified.roles,
          permissions: verified.permissions,
          attributes: verified.attributes,
          ephemeralUserToken: params.identityToken,
        },
        actorName: verified.name,
      };
    }

    // Level 1: browser_proxy (Zero Backend Code)
    return this.buildBrowserProxyFallbackContext(
      tenantId,
      system,
      targetSystem,
      effectiveSigningSecret,
      params.browserActorContext,
    );
  }

  private buildBrowserProxyFallbackContext(
    tenantId: string,
    system: ExternalSystem,
    targetSystem: ExecutionTargetSystem,
    signingSecret: string,
    browserCtx?: CopilotBrowserActorContextDto,
  ): VerifiedCopilotContext {
    return {
      tenantId,
      system: { ...system, executionMode: ExecutionMode.BrowserProxy },
      targetSystem: {
        ...targetSystem,
        executionMode: ExecutionMode.BrowserProxy,
        serviceApiKey: null,
      },
      signingSecret,
      actor: {
        externalUserId: browserCtx?.externalUserId?.trim() || 'browser_session_user',
        email: browserCtx?.email ?? null,
        roles: browserCtx?.roles ?? [],
        permissions: browserCtx?.permissions ?? [],
        attributes: browserCtx?.attributes ?? {},
      },
      actorName: browserCtx?.name ?? null,
    };
  }

  private assertAllowedRequestOrigin(
    requestOrigin: string | undefined,
    system: Pick<ExternalSystem, 'baseUrl' | 'allowedDomains'>,
  ): void {
    const trimmed = requestOrigin?.trim();
    if (!trimmed) {
      return;
    }

    const incomingHost = extractOriginHostname(trimmed);
    if (!incomingHost) {
      throw new ForbiddenException({
        code: AuthErrorCode.InsufficientRole,
        message: 'Origin header is malformed',
      });
    }

    const allowedHosts = new Set<string>(
      system.allowedDomains.map((domain) => domain.trim().toLowerCase()).filter(Boolean),
    );
    const baseHost = extractOriginHostname(system.baseUrl);
    if (baseHost) {
      allowedHosts.add(baseHost);
    }

    const webAppUrl = this.configService?.get('WEB_APP_URL', { infer: true });
    const webAppHost = webAppUrl ? extractOriginHostname(webAppUrl) : null;
    if (webAppHost) {
      allowedHosts.add(webAppHost);
    }

    const corsOrigins = this.configService?.get('CORS_ORIGINS', { infer: true }) ?? [];
    for (const origin of corsOrigins) {
      const host = extractOriginHostname(origin);
      if (host) {
        allowedHosts.add(host);
      }
    }

    const isProd = this.configService?.get('NODE_ENV', { infer: true }) === NodeEnv.Production;
    const allowLocal =
      !isProd && this.configService?.get('ALLOW_LOCAL_DEV_EGRESS', { infer: true }) === true;
    if (allowLocal && (incomingHost === 'localhost' || incomingHost === '127.0.0.1')) {
      return;
    }

    if (!allowedHosts.has(incomingHost)) {
      throw new ForbiddenException({
        code: AuthErrorCode.InsufficientRole,
        message: 'Request origin is not authorized for this Copilot system',
      });
    }
  }

  private async verifyHostJwt(
    token: string,
    secret: string,
  ): Promise<{ actor: ExecutionActorContext; name: string | null }> {
    try {
      const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
        algorithms: ['HS256'],
      });
      if (typeof payload.sub !== 'string' || payload.sub.trim().length === 0) {
        throw new Error('Missing sub claim');
      }
      return {
        actor: {
          externalUserId: payload.sub.trim(),
          email: typeof payload.email === 'string' ? payload.email : null,
          roles: asStringArray(payload.roles),
          permissions: asStringArray(payload.permissions),
          attributes: asRecord(payload.attributes),
        },
        name: typeof payload.name === 'string' ? payload.name : null,
      };
    } catch {
      throw new UnauthorizedException({
        code: AuthErrorCode.Unauthenticated,
        message: 'Invalid or expired Host identity token',
      });
    }
  }
}
