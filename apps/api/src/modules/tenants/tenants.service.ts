import { randomBytes } from 'node:crypto';
import { ConflictException, Injectable } from '@nestjs/common';
import { AuthErrorCode } from '@repix/contracts';
import type {
  LanguageCode,
  SessionStateDto,
  WorkspaceListResponseDto,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import type { AuthenticatedSessionContext } from '../../common/decorators/auth.decorators.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import { SessionsService } from '../auth/sessions.service.js';
import { MembershipsService } from '../memberships/memberships.service.js';
import type { CreateWorkspaceDto } from './dto/create-workspace.dto.js';

const DEFAULT_TIMEZONE = 'Africa/Cairo';

export function buildBaseWorkspaceSlug(name: string): string {
  const ascii = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
    .replace(/-+$/g, '');

  if (ascii.length >= 2) {
    return ascii;
  }

  return `ws-${randomBytes(4).toString('hex')}`;
}

@Injectable()
export class TenantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly membershipsService: MembershipsService,
    private readonly sessionsService: SessionsService,
    private readonly auditService: AuditService,
  ) {}

  private async resolveUniqueAutoSlug(
    baseName: string,
    tx: Prisma.TransactionClient,
  ): Promise<string> {
    const base = buildBaseWorkspaceSlug(baseName);
    const existing = await tx.tenant.findUnique({ where: { slug: base }, select: { id: true } });
    if (!existing) {
      return base;
    }

    const candidates = Array.from({ length: 4 }, () =>
      `${base}-${randomBytes(3).toString('hex')}`.slice(0, 63),
    );
    const collisions = await tx.tenant.findMany({
      where: { slug: { in: candidates } },
      select: { slug: true },
    });
    const takenSlugs = new Set(collisions.map((row) => row.slug));
    const available = candidates.find((candidate) => !takenSlugs.has(candidate));

    return available ?? `ws-${randomBytes(6).toString('hex')}`;
  }

  async createWorkspaceInTx(
    tx: Prisma.TransactionClient,
    params: {
      userId: string;
      dto: CreateWorkspaceDto;
      fallbackLanguage: LanguageCode;
      requestId: string | null;
    },
  ): Promise<WorkspaceSummaryDto> {
    const slug = params.dto.slug
      ? params.dto.slug
      : await this.resolveUniqueAutoSlug(params.dto.name, tx);
    const defaultLanguage = params.dto.defaultLanguage ?? params.fallbackLanguage;
    const timezone = params.dto.timezone ?? DEFAULT_TIMEZONE;

    try {
      const tenant = await tx.tenant.create({
        data: {
          name: params.dto.name.trim(),
          slug,
          defaultLanguage,
          timezone,
          status: 'active',
          businessProfile: { create: {} },
        },
      });

      const membership = await this.membershipsService.createOwnerMembership(
        {
          tenantId: tenant.id,
          userId: params.userId,
        },
        tx,
      );

      await this.auditService.record(
        {
          action: AuditAction.WorkspaceCreated,
          outcome: 'success',
          tenantId: tenant.id,
          actorUserId: params.userId,
          targetType: 'workspace',
          targetId: tenant.id,
          requestId: params.requestId,
          metadata: { slug: tenant.slug, defaultLanguage, timezone },
        },
        tx,
      );

      return {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        defaultLanguage: tenant.defaultLanguage,
        timezone: tenant.timezone,
        role: membership.role,
      };
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException({
          code: AuthErrorCode.WorkspaceSlugTaken,
          message: 'This workspace URL identifier is already in use.',
        });
      }
      throw error;
    }
  }

  async createWorkspaceForSession(
    session: AuthenticatedSessionContext,
    dto: CreateWorkspaceDto,
    requestId: string | null,
  ): Promise<WorkspaceSummaryDto> {
    return this.prisma.$transaction(async (tx) => {
      const workspace = await this.createWorkspaceInTx(tx, {
        userId: session.user.id,
        dto,
        fallbackLanguage: session.user.preferredLanguage,
        requestId,
      });

      await this.sessionsService.setActiveWorkspace(session.sessionId, workspace.id, tx);
      return workspace;
    });
  }

  async updateWorkspaceDetailsInTx(
    tx: Prisma.TransactionClient,
    workspaceId: string,
    details: { name: string; defaultLanguage: LanguageCode; timezone: string },
  ): Promise<void> {
    await tx.tenant.update({ where: { id: workspaceId }, data: details });
  }

  async listWorkspacesForUser(userId: string): Promise<WorkspaceListResponseDto> {
    const items = await this.membershipsService.listActiveWorkspaceSummariesForUser(userId);
    return { items };
  }

  async switchActiveWorkspace(
    session: AuthenticatedSessionContext,
    verifiedWorkspace: WorkspaceSummaryDto,
    requestId: string | null,
  ): Promise<SessionStateDto> {
    await this.prisma.$transaction(async (tx) => {
      await this.sessionsService.setActiveWorkspace(session.sessionId, verifiedWorkspace.id, tx);
      await this.auditService.record(
        {
          action: AuditAction.WorkspaceSwitched,
          outcome: 'success',
          tenantId: verifiedWorkspace.id,
          actorUserId: session.user.id,
          targetType: 'workspace',
          targetId: verifiedWorkspace.id,
          requestId,
        },
        tx,
      );
    });

    const workspaces = await this.membershipsService.listActiveWorkspaceSummariesForUser(
      session.user.id,
    );

    return {
      user: session.user,
      activeWorkspace: verifiedWorkspace,
      workspaces,
    };
  }
}
