import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { ExecutionMode } from '@repix/contracts';
import { SignJWT } from 'jose';
import { vi } from 'vitest';
import { validateEnv, type Env } from '../../config/env.validation.js';
import { ExternalSystemsService } from '../action-catalog/external-systems.service.js';
import { SafeHttpTransport } from '../action-executor/safe-http.transport.js';
import { CopilotIdentityService } from './copilot-identity.service.js';

describe('CopilotIdentityService', () => {
  it('verifies HS256 Host JWT for Level 3 server_act_as and rejects forged tokens', async () => {
    const jwtSecret = 'repix-host-jwt-signing-secret-32b!';
    const resolveByPublicKey = vi.fn<() => Promise<unknown>>().mockResolvedValue({
      tenantId: 'tenant-1',
      system: {
        id: 'sys-1',
        publicKey: 'pk_stg_123',
        baseUrl: 'https://crm.acme.com',
        allowedDomains: ['crm.acme.com'],
        executionMode: ExecutionMode.ServerActAs,
        identityEndpoint: null,
      },
      jwtSigningSecret: jwtSecret,
      signingSecret: 'hmac-secret-1',
      serviceApiKey: 'svc-key-1',
    });

    const moduleRef = await Test.createTestingModule({
      providers: [
        CopilotIdentityService,
        { provide: ExternalSystemsService, useValue: { resolveByPublicKey } },
        {
          provide: SafeHttpTransport,
          useValue: { verifyIdentityWithUserToken: vi.fn<() => Promise<null>>() },
        },
      ],
    }).compile();

    const service = moduleRef.get(CopilotIdentityService);
    const validJwt = await new SignJWT({
      name: 'Sara Ahmed',
      email: 'sara@acme.com',
      roles: ['sales_agent'],
      permissions: ['quotes:create'],
      attributes: { branch_id: 'cairo_01' },
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('emp_482')
      .setIssuedAt()
      .setExpirationTime('10m')
      .sign(new TextEncoder().encode(jwtSecret));

    const ctx = await service.verifyContext({
      publicKey: 'pk_stg_123',
      identityToken: validJwt,
    });

    expect(ctx.tenantId).toBe('tenant-1');
    expect(ctx.actor.externalUserId).toBe('emp_482');
    expect(ctx.actor.roles).toEqual(['sales_agent']);
    expect(ctx.actor.attributes).toEqual({ branch_id: 'cairo_01' });

    // Forged JWT signed with wrong secret MUST be rejected even when allowBrowserSessionFallback is true
    const forgedJwt = await new SignJWT({ roles: ['super_admin'] })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('emp_482')
      .setExpirationTime('10m')
      .sign(new TextEncoder().encode('wrong-secret-key-0000000000000000'));

    await expect(
      service.verifyContext({
        publicKey: 'pk_stg_123',
        identityToken: forgedJwt,
        allowBrowserSessionFallback: true,
      }),
    ).rejects.toThrow(/Invalid or expired/);

    // When no identityToken is supplied and allowBrowserSessionFallback is true, safely downgrades to BrowserProxy with serviceApiKey stripped
    const fallbackCtx = await service.verifyContext({
      publicKey: 'pk_stg_123',
      allowBrowserSessionFallback: true,
    });
    expect(fallbackCtx.system.executionMode).toBe(ExecutionMode.BrowserProxy);
    expect(fallbackCtx.targetSystem.serviceApiKey).toBeNull();
    expect(fallbackCtx.actor.externalUserId).toBe('browser_session_user');
  });

  it('supports Level 1 browser_proxy without requiring a Host JWT', async () => {
    const resolveByPublicKey = vi.fn<() => Promise<unknown>>().mockResolvedValue({
      tenantId: 'tenant-1',
      system: {
        id: 'sys-bp',
        publicKey: 'pk_stg_bp',
        baseUrl: 'https://crm.acme.com',
        allowedDomains: ['crm.acme.com'],
        executionMode: ExecutionMode.BrowserProxy,
        identityEndpoint: null,
      },
      jwtSigningSecret: null,
      signingSecret: 'hmac-bp',
      serviceApiKey: null,
    });

    const moduleRef = await Test.createTestingModule({
      providers: [
        CopilotIdentityService,
        { provide: ExternalSystemsService, useValue: { resolveByPublicKey } },
        {
          provide: SafeHttpTransport,
          useValue: { verifyIdentityWithUserToken: vi.fn<() => Promise<null>>() },
        },
      ],
    }).compile();

    const service = moduleRef.get(CopilotIdentityService);
    const ctx = await service.verifyContext({
      publicKey: 'pk_stg_bp',
      browserActorContext: { externalUserId: 'emp_1', roles: ['sales_agent'] },
    });

    expect(ctx.actor.externalUserId).toBe('emp_1');
    expect(ctx.actor.roles).toEqual(['sales_agent']);
  });

  it('enforces server-side Origin allowlist against system allowedDomains and Repix WEB_APP_URL', async () => {
    const resolveByPublicKey = vi.fn<() => Promise<unknown>>().mockResolvedValue({
      tenantId: 'tenant-1',
      system: {
        id: 'sys-origin',
        publicKey: 'pk_live_origin',
        baseUrl: 'https://crm.acme.com',
        allowedDomains: ['crm.acme.com', 'portal.acme.com'],
        executionMode: ExecutionMode.BrowserProxy,
        identityEndpoint: null,
      },
      jwtSigningSecret: null,
      signingSecret: 'hmac-origin',
      serviceApiKey: null,
    });
    const configService = new ConfigService<Env, true>(
      validateEnv({
        NODE_ENV: 'development',
        WEB_APP_URL: 'https://app.repix.ai',
        CORS_ORIGINS: 'https://app.repix.ai',
      }),
    );

    const moduleRef = await Test.createTestingModule({
      providers: [
        CopilotIdentityService,
        { provide: ExternalSystemsService, useValue: { resolveByPublicKey } },
        {
          provide: SafeHttpTransport,
          useValue: { verifyIdentityWithUserToken: vi.fn<() => Promise<null>>() },
        },
        { provide: ConfigService, useValue: configService },
      ],
    }).compile();

    const service = moduleRef.get(CopilotIdentityService);

    await expect(
      service.verifyContext({
        publicKey: 'pk_live_origin',
        requestOrigin: 'https://portal.acme.com',
      }),
    ).resolves.toMatchObject({ tenantId: 'tenant-1' });

    await expect(
      service.verifyContext({
        publicKey: 'pk_live_origin',
        requestOrigin: 'https://app.repix.ai',
      }),
    ).resolves.toMatchObject({ tenantId: 'tenant-1' });

    await expect(
      service.verifyContext({
        publicKey: 'pk_live_origin',
        requestOrigin: 'https://evil-phishing.example',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
