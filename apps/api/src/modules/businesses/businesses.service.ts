import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthErrorCode, OnboardingStepKey } from '@repix/contracts';
import type {
  BusinessProfileDto,
  OnboardingStatusDto,
  OnboardingStepStatus,
  WeeklyHours,
} from '@repix/contracts';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import { KnowledgeService } from '../knowledge/knowledge.service.js';
import { MembershipsService } from '../memberships/memberships.service.js';
import { TenantsService } from '../tenants/tenants.service.js';
import type {
  UpdateBusinessProfileDto,
  UpdateWorkingHoursDto,
} from './dto/business-profile.dto.js';
import { validateWeeklyHours } from '../../common/policies/working-hours.policy.js';

const PROFILE_INCLUDE = { tenant: true, updatedByUser: { select: { fullName: true } } } as const;

type ProfileRow = Prisma.BusinessProfileGetPayload<{ include: typeof PROFILE_INCLUDE }>;

interface Actor {
  userId: string;
  requestId: string | null;
}

const PROFILE_FIELDS = [
  'category',
  'categoryCustomLabel',
  'description',
  'publicPhone',
  'publicWhatsapp',
  'businessEmail',
  'website',
  'governorateCity',
  'streetAddress',
  'mapLink',
] as const;

function isComplete(row: ProfileRow): boolean {
  const hasContact = Boolean(row.publicPhone ?? row.publicWhatsapp ?? row.businessEmail);
  return Boolean(row.tenant.name && row.category && row.governorateCity && hasContact);
}

/** Stored hours were validated on write; re-parsing gives a typed value from `jsonb`. */
function readStoredHours(stored: Prisma.JsonValue): WeeklyHours | null {
  if (stored === null) {
    return null;
  }
  const result = validateWeeklyHours(stored);
  return result.ok ? result.hours : null;
}

function toStatus(done: boolean): OnboardingStepStatus {
  return done ? 'done' : 'todo';
}

function toDto(row: ProfileRow): BusinessProfileDto {
  return {
    workspaceId: row.tenantId,
    displayName: row.tenant.name,
    category: row.category,
    categoryCustomLabel: row.categoryCustomLabel,
    description: row.description,
    defaultLanguage: row.tenant.defaultLanguage,
    timezone: row.tenant.timezone,
    publicPhone: row.publicPhone,
    publicWhatsapp: row.publicWhatsapp,
    businessEmail: row.businessEmail,
    website: row.website,
    governorateCity: row.governorateCity,
    streetAddress: row.streetAddress,
    mapLink: row.mapLink,
    workingHours: readStoredHours(row.workingHours),
    version: row.version,
    hoursVersion: row.hoursVersion,
    isComplete: isComplete(row),
    lastUpdatedByName: row.updatedByUser?.fullName ?? null,
    lastUpdatedAt: row.updatedAt.toISOString(),
  };
}

function versionConflict(): ConflictException {
  return new ConflictException({
    code: AuthErrorCode.BusinessProfileVersionConflict,
    message: 'This profile changed since you opened it. Review the latest version.',
  });
}

@Injectable()
export class BusinessesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantsService: TenantsService,
    private readonly membershipsService: MembershipsService,
    private readonly auditService: AuditService,
    private readonly knowledgeService: KnowledgeService,
  ) {}

  private async loadRow(
    workspaceId: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<ProfileRow> {
    const row = await client.businessProfile.findUnique({
      where: { tenantId: workspaceId },
      include: PROFILE_INCLUDE,
    });
    if (!row) {
      throw new NotFoundException({
        code: AuthErrorCode.InternalError,
        message: 'Business profile not found.',
      });
    }
    return row;
  }

  async getProfile(workspaceId: string): Promise<BusinessProfileDto> {
    return toDto(await this.loadRow(workspaceId));
  }

  async updateProfile(
    workspaceId: string,
    dto: UpdateBusinessProfileDto,
    actor: Actor,
  ): Promise<BusinessProfileDto> {
    return this.prisma.$transaction(async (tx) => {
      const current = await this.loadRow(workspaceId, tx);
      const next = {
        category: dto.category,
        categoryCustomLabel: dto.category === 'other' ? (dto.categoryCustomLabel ?? null) : null,
        description: dto.description ?? null,
        publicPhone: dto.publicPhone ?? null,
        publicWhatsapp: dto.publicWhatsapp ?? null,
        businessEmail: dto.businessEmail ?? null,
        website: dto.website ?? null,
        governorateCity: dto.governorateCity ?? null,
        streetAddress: dto.streetAddress ?? null,
        mapLink: dto.mapLink ?? null,
      };

      const updated = await tx.businessProfile.updateMany({
        where: { tenantId: workspaceId, version: dto.expectedVersion },
        data: { ...next, version: { increment: 1 }, updatedByUserId: actor.userId },
      });
      if (updated.count === 0) {
        throw versionConflict();
      }

      await this.tenantsService.updateWorkspaceDetailsInTx(tx, workspaceId, {
        name: dto.displayName,
        defaultLanguage: dto.defaultLanguage,
        timezone: dto.timezone,
      });

      const changedFields: string[] = PROFILE_FIELDS.filter(
        (field) => current[field] !== next[field],
      );
      if (current.tenant.name !== dto.displayName) {
        changedFields.push('displayName');
      }
      if (current.tenant.defaultLanguage !== dto.defaultLanguage) {
        changedFields.push('defaultLanguage');
      }
      if (current.tenant.timezone !== dto.timezone) {
        changedFields.push('timezone');
      }

      await this.auditService.record(
        {
          action: AuditAction.BusinessProfileUpdated,
          outcome: 'success',
          tenantId: workspaceId,
          actorUserId: actor.userId,
          targetType: 'business_profile',
          targetId: current.id,
          requestId: actor.requestId,
          metadata: { changedFields },
        },
        tx,
      );

      return toDto(await this.loadRow(workspaceId, tx));
    });
  }

  async updateHours(
    workspaceId: string,
    dto: UpdateWorkingHoursDto,
    actor: Actor,
  ): Promise<BusinessProfileDto> {
    const validation = validateWeeklyHours(dto.hours);
    if (!validation.ok) {
      throw new BadRequestException({
        code: AuthErrorCode.ValidationError,
        message: 'Request validation failed.',
        details: validation.details,
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.businessProfile.updateMany({
        where: { tenantId: workspaceId, hoursVersion: dto.expectedHoursVersion },
        data: {
          workingHours: validation.hours,
          hoursVersion: { increment: 1 },
          updatedByUserId: actor.userId,
        },
      });
      if (updated.count === 0) {
        throw versionConflict();
      }

      const row = await this.loadRow(workspaceId, tx);
      await this.auditService.record(
        {
          action: AuditAction.BusinessHoursUpdated,
          outcome: 'success',
          tenantId: workspaceId,
          actorUserId: actor.userId,
          targetType: 'business_profile',
          targetId: row.id,
          requestId: actor.requestId,
          metadata: { changedFields: ['workingHours'] },
        },
        tx,
      );
      return toDto(row);
    });
  }

  async getOnboardingStatus(workspaceId: string): Promise<OnboardingStatusDto> {
    const [row, hasTeam, connectedChannelCount, hasKnowledge] = await Promise.all([
      this.loadRow(workspaceId),
      this.membershipsService.hasTeammateOrPendingInvitation(workspaceId),
      this.prisma.channel.count({
        where: { tenantId: workspaceId, status: { not: 'disconnected' } },
      }),
      this.knowledgeService.hasApprovedEntry(workspaceId),
    ]);
    const profile = toDto(row);

    const steps: OnboardingStatusDto['steps'] = [
      { key: OnboardingStepKey.Profile, status: toStatus(profile.isComplete) },
      { key: OnboardingStepKey.Hours, status: toStatus(profile.workingHours !== null) },
      { key: OnboardingStepKey.Team, status: toStatus(hasTeam) },
      { key: OnboardingStepKey.Channels, status: toStatus(connectedChannelCount > 0) },
      { key: OnboardingStepKey.Knowledge, status: toStatus(hasKnowledge) },
    ];

    return {
      steps,
      doneCount: steps.filter((step) => step.status === 'done').length,
      availableCount: steps.filter((step) => step.status !== 'coming_soon').length,
      workingHours: profile.workingHours,
    };
  }
}
