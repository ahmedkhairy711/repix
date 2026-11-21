import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';
import { generateOpaqueToken, hashOpaqueToken } from '../../common/crypto/crypto.util.js';
import type { AuthenticatedSessionContext } from '../../common/decorators/auth.decorators.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { NodeEnv } from '../../config/env.validation.js';
import type { Env, SessionCookieSameSite } from '../../config/env.validation.js';
import type { Prisma, Session } from '../../generated/prisma/client.js';

export interface CreateSessionInput {
  userId: string;
  activeTenantId: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface CreatedSessionResult {
  session: Session;
  rawToken: string;
}

function isCookieMap(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

@Injectable()
export class SessionsService {
  private readonly cookieName: string;
  private readonly cookieSameSite: SessionCookieSameSite;
  private readonly cookieDomain: string;
  private readonly sessionTtlMs: number;
  private readonly isProduction: boolean;

  constructor(
    private readonly prisma: PrismaService,
    configService: ConfigService<Env, true>,
  ) {
    this.cookieName = configService.get('SESSION_COOKIE_NAME', { infer: true });
    this.cookieSameSite = configService.get('SESSION_COOKIE_SAME_SITE', { infer: true });
    this.cookieDomain = configService.get('SESSION_COOKIE_DOMAIN', { infer: true });
    const ttlDays = configService.get('SESSION_TTL_DAYS', { infer: true });
    this.sessionTtlMs = ttlDays * 24 * 60 * 60 * 1000;
    this.isProduction = configService.get('NODE_ENV', { infer: true }) === NodeEnv.Production;
  }

  private baseCookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: this.cookieSameSite,
      secure: this.isProduction || this.cookieSameSite === 'none',
      path: '/api',
      ...(this.cookieDomain.length > 0 ? { domain: this.cookieDomain } : {}),
    };
  }

  readSessionCookie(req: Request): string | null {
    const cookies: unknown = req.cookies;
    if (!isCookieMap(cookies)) {
      return null;
    }
    const raw = cookies[this.cookieName];
    if (typeof raw !== 'string' || raw.trim().length === 0) {
      return null;
    }
    return raw.trim();
  }

  attachSessionCookie(res: Response, rawToken: string): void {
    res.cookie(this.cookieName, rawToken, {
      ...this.baseCookieOptions(),
      maxAge: this.sessionTtlMs,
    });
  }

  clearSessionCookie(res: Response): void {
    res.clearCookie(this.cookieName, this.baseCookieOptions());
  }

  async createSession(
    input: CreateSessionInput,
    tx?: Prisma.TransactionClient,
  ): Promise<CreatedSessionResult> {
    const client = tx ?? this.prisma;
    const rawToken = generateOpaqueToken();
    const tokenHash = hashOpaqueToken(rawToken);
    const expiresAt = new Date(Date.now() + this.sessionTtlMs);

    const session = await client.session.create({
      data: {
        userId: input.userId,
        activeTenantId: input.activeTenantId,
        tokenHash,
        ipAddress: input.ipAddress ? input.ipAddress.slice(0, 64) : null,
        userAgent: input.userAgent ? input.userAgent.slice(0, 512) : null,
        expiresAt,
      },
    });

    return { session, rawToken };
  }

  async validateSessionToken(rawToken: string): Promise<AuthenticatedSessionContext | null> {
    const tokenHash = hashOpaqueToken(rawToken);
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!session) {
      return null;
    }

    if (session.revokedAt !== null || session.expiresAt.getTime() <= Date.now()) {
      return null;
    }

    if (session.user.status !== 'active') {
      return null;
    }

    await this.prisma.session.update({
      where: { id: session.id },
      data: { lastSeenAt: new Date() },
    });

    return {
      sessionId: session.id,
      activeTenantId: session.activeTenantId,
      user: {
        id: session.user.id,
        email: session.user.email,
        fullName: session.user.fullName,
        avatarUrl: session.user.avatarUrl,
        preferredLanguage: session.user.preferredLanguage,
      },
    };
  }

  async setActiveWorkspace(
    sessionId: string,
    activeTenantId: string | null,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const client = tx ?? this.prisma;
    await client.session.update({
      where: { id: sessionId },
      data: { activeTenantId },
    });
  }

  async descopeActiveWorkspaceForUser(
    userId: string,
    revokedTenantId: string,
    fallbackTenantId: string | null,
    tx?: Prisma.TransactionClient,
  ): Promise<number> {
    const client = tx ?? this.prisma;
    const result = await client.session.updateMany({
      where: {
        userId,
        activeTenantId: revokedTenantId,
        revokedAt: null,
      },
      data: {
        activeTenantId: fallbackTenantId,
      },
    });
    return result.count;
  }

  async revokeSession(sessionId: string, tx?: Prisma.TransactionClient): Promise<void> {
    const client = tx ?? this.prisma;
    await client.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllForUser(userId: string, tx?: Prisma.TransactionClient): Promise<number> {
    const client = tx ?? this.prisma;
    const result = await client.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return result.count;
  }
}
