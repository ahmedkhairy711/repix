import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AuthErrorCode,
  ExecutionMode,
  type AuthUserDto,
  type CopilotPortalSessionDto,
  type TenantRole,
} from '@repix/contracts';
import { SignJWT } from 'jose';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { ExternalSystemsService } from '../action-catalog/external-systems.service.js';

const PORTAL_JWT_TTL_SECONDS = 600;

/**
 * Mints short-lived portal bootstrap sessions for Repix's Standalone AI Assistant (`/app/assistant`),
 * enabling 50–5,000 employees to use Copilot from any browser or mobile phone without installing a
 * script or browser extension (`024-copilot-enterprise-deployment`).
 */
@Injectable()
export class CopilotPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly externalSystemsService: ExternalSystemsService,
  ) {}

  async createPortalSession(
    tenantId: string,
    systemId: string,
    user: AuthUserDto,
    role: TenantRole,
  ): Promise<CopilotPortalSessionDto> {
    const row = await this.prisma.externalSystem.findFirst({
      where: { id: systemId, tenantId, status: 'active' },
    });
    if (!row) {
      throw new NotFoundException({
        code: AuthErrorCode.ExternalSystemNotFound,
        message: 'External system not found or inactive',
      });
    }

    const resolved = await this.externalSystemsService.resolveByPublicKey(row.publicKey);
    if (!resolved || resolved.tenantId !== tenantId) {
      throw new NotFoundException({
        code: AuthErrorCode.ExternalSystemNotFound,
        message: 'External system not found or inactive',
      });
    }

    if (row.executionMode === ExecutionMode.ServerActAs) {
      if (!resolved.jwtSigningSecret) {
        return {
          systemId: row.id,
          systemName: row.name,
          publicKey: row.publicKey,
          executionMode: row.executionMode,
          portalReady: false,
          identityToken: null,
          requiresUserToken: false,
          expiresAt: null,
        };
      }

      const expiresAt = new Date(Date.now() + PORTAL_JWT_TTL_SECONDS * 1000);
      const identityToken = await new SignJWT({
        email: user.email,
        name: user.fullName,
        roles: [role],
        permissions: [],
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(user.id)
        .setIssuedAt()
        .setExpirationTime(`${String(PORTAL_JWT_TTL_SECONDS)}s`)
        .sign(new TextEncoder().encode(resolved.jwtSigningSecret));

      return {
        systemId: row.id,
        systemName: row.name,
        publicKey: row.publicKey,
        executionMode: row.executionMode,
        portalReady: true,
        identityToken,
        requiresUserToken: false,
        expiresAt: expiresAt.toISOString(),
      };
    }

    if (row.executionMode === ExecutionMode.UserTokenPassthrough) {
      return {
        systemId: row.id,
        systemName: row.name,
        publicKey: row.publicKey,
        executionMode: row.executionMode,
        portalReady: true,
        identityToken: null,
        requiresUserToken: true,
        expiresAt: null,
      };
    }

    // Level 1 `browser_proxy` requires running inside the host CRM browser tab (script/proxy/extension).
    return {
      systemId: row.id,
      systemName: row.name,
      publicKey: row.publicKey,
      executionMode: row.executionMode,
      portalReady: false,
      identityToken: null,
      requiresUserToken: false,
      expiresAt: null,
    };
  }
}
