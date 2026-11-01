import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthErrorCode } from '@repix/contracts';
import type {
  ConversationLeadDto,
  LeadDetailDto,
  LeadDto,
  LeadListDto,
  LeadStatus,
} from '@repix/contracts';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { ConversationsService } from '../conversations/conversations.service.js';

const LIST_LIMIT = 100;

const leadInclude = {
  contact: { select: { displayName: true, externalContactId: true } },
  channel: { select: { provider: true } },
  createdByUser: { select: { fullName: true } },
} satisfies Prisma.LeadInclude;

type LeadRow = Prisma.LeadGetPayload<{ include: typeof leadInclude }>;

function toLeadDto(lead: LeadRow): LeadDto {
  return {
    id: lead.id,
    status: lead.status,
    version: lead.version,
    interest: lead.interest,
    conversationId: lead.conversationId,
    contact: lead.contact,
    channel: lead.channel,
    createdByName: lead.createdByUser?.fullName ?? null,
    createdAt: lead.createdAt.toISOString(),
    updatedAt: lead.updatedAt.toISOString(),
  };
}

function leadNotFound(): NotFoundException {
  return new NotFoundException({ code: AuthErrorCode.LeadNotFound, message: 'Lead not found.' });
}

export interface LeadChanges {
  status?: LeadStatus;
  interest?: string | null;
  expectedVersion: number;
}

@Injectable()
export class LeadsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly conversations: ConversationsService,
  ) {}

  async getForConversation(tenantId: string, conversationId: string): Promise<ConversationLeadDto> {
    await this.conversations.conversationRef(tenantId, conversationId);
    const lead = await this.prisma.lead.findFirst({
      where: { conversationId, tenantId },
      select: { id: true },
    });
    return { lead: lead ? await this.get(tenantId, lead.id) : null };
  }

  /** Creates the conversation's lead, or returns the existing one. Safe to repeat. */
  async createForConversation(
    tenantId: string,
    conversationId: string,
    userId: string,
    interest: string | null,
  ): Promise<LeadDetailDto> {
    const conversation = await this.conversations.conversationRef(tenantId, conversationId);
    const leadId = await this.prisma.$transaction(async (tx) => {
      const inserted = await tx.lead.createManyAndReturn({
        data: {
          tenantId,
          conversationId,
          contactId: conversation.contactId,
          channelId: conversation.channelId,
          interest,
          createdByUserId: userId,
        },
        skipDuplicates: true,
      });
      const created = inserted[0];
      if (created) {
        await tx.leadActivity.create({
          data: {
            tenantId,
            leadId: created.id,
            actorUserId: userId,
            type: 'created',
            toStatus: 'new',
          },
        });
        return created.id;
      }
      const existing = await tx.lead.findFirstOrThrow({ where: { conversationId, tenantId } });
      return existing.id;
    });
    return this.get(tenantId, leadId);
  }

  async list(tenantId: string, status?: LeadStatus): Promise<LeadListDto> {
    const leads = await this.prisma.lead.findMany({
      where: { tenantId, ...(status ? { status } : {}) },
      include: leadInclude,
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: LIST_LIMIT,
    });
    return { items: leads.map(toLeadDto) };
  }

  async get(tenantId: string, leadId: string): Promise<LeadDetailDto> {
    const lead = await this.prisma.lead.findFirst({
      where: { id: leadId, tenantId },
      include: {
        ...leadInclude,
        activities: {
          include: { actorUser: { select: { fullName: true } } },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        },
      },
    });
    if (!lead) {
      throw leadNotFound();
    }
    return {
      lead: toLeadDto(lead),
      activities: lead.activities.map((activity) => ({
        id: activity.id,
        type: activity.type,
        fromStatus: activity.fromStatus,
        toStatus: activity.toStatus,
        body: activity.body,
        actorName: activity.actorUser?.fullName ?? null,
        createdAt: activity.createdAt.toISOString(),
      })),
    };
  }

  /** Applies changes only to the version the caller saw, and records each change. */
  async update(
    tenantId: string,
    leadId: string,
    userId: string,
    changes: LeadChanges,
  ): Promise<LeadDetailDto> {
    await this.prisma.$transaction(async (tx) => {
      const current = await tx.lead.findFirst({ where: { id: leadId, tenantId } });
      if (!current) {
        throw leadNotFound();
      }
      const statusChanged = changes.status !== undefined && changes.status !== current.status;
      const interestChanged =
        changes.interest !== undefined && changes.interest !== current.interest;

      const updated = await tx.lead.updateMany({
        where: { id: leadId, tenantId, version: changes.expectedVersion },
        data: {
          ...(statusChanged ? { status: changes.status } : {}),
          ...(interestChanged ? { interest: changes.interest } : {}),
          version: { increment: 1 },
        },
      });
      if (updated.count === 0) {
        throw new ConflictException({
          code: AuthErrorCode.LeadVersionConflict,
          message: 'This lead changed. Review the latest version.',
        });
      }

      const activities: Prisma.LeadActivityCreateManyInput[] = [];
      if (statusChanged) {
        activities.push({
          tenantId,
          leadId,
          actorUserId: userId,
          type: 'status_changed',
          fromStatus: current.status,
          toStatus: changes.status,
        });
      }
      if (interestChanged) {
        activities.push({
          tenantId,
          leadId,
          actorUserId: userId,
          type: 'interest_changed',
          body: changes.interest ?? null,
        });
      }
      if (activities.length > 0) {
        await tx.leadActivity.createMany({ data: activities });
      }
    });
    return this.get(tenantId, leadId);
  }

  async addNote(
    tenantId: string,
    leadId: string,
    userId: string,
    body: string,
  ): Promise<LeadDetailDto> {
    await this.prisma.$transaction(async (tx) => {
      const touched = await tx.lead.updateMany({
        where: { id: leadId, tenantId },
        data: { updatedAt: new Date() },
      });
      if (touched.count === 0) {
        throw leadNotFound();
      }
      await tx.leadActivity.create({
        data: { tenantId, leadId, actorUserId: userId, type: 'note_added', body: body.trim() },
      });
    });
    return this.get(tenantId, leadId);
  }
}
