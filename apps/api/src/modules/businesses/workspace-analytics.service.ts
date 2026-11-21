import { Injectable } from '@nestjs/common';
import type { WorkspaceOverviewAnalyticsDto } from '@repix/contracts';
import { PrismaService } from '../../common/prisma/prisma.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class WorkspaceAnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverviewAnalytics(
    workspaceId: string,
    userId: string,
    requestedDays?: number,
  ): Promise<WorkspaceOverviewAnalyticsDto> {
    const windowDays: 7 | 30 = requestedDays === 30 ? 30 : 7;
    const since = new Date(Date.now() - windowDays * DAY_MS);

    const [
      openCount,
      pendingCount,
      closedCount,
      aiPausedCount,
      unreadRows,
      inboundMessagesWindow,
      aiRepliesWindow,
      agentRepliesWindow,
      totalLeads,
      newLeadsInWindowCount,
      qualifiedLeadsCount,
      wonLeadsCount,
      channels,
      approvedKnowledgeCount,
      draftKnowledgeCount,
      connectedSystemsCount,
      enabledActionsCount,
      executionsWindow,
      completedExecutionsWindow,
      pendingApprovalsCount,
    ] = await Promise.all([
      this.prisma.conversation.count({ where: { tenantId: workspaceId, status: 'open' } }),
      this.prisma.conversation.count({ where: { tenantId: workspaceId, status: 'pending' } }),
      this.prisma.conversation.count({ where: { tenantId: workspaceId, status: 'closed' } }),
      this.prisma.conversation.count({
        where: {
          tenantId: workspaceId,
          status: { in: ['open', 'pending'] },
          aiPausedAt: { not: null },
        },
      }),
      this.prisma.$queryRaw<{ conversations: number }[]>`
        SELECT COUNT(*)::int AS conversations
        FROM conversations c
        LEFT JOIN conversation_read_states r
          ON r.conversation_id = c.id AND r.user_id = ${userId}::uuid
        WHERE c.tenant_id = ${workspaceId}::uuid
          AND c.status IN ('open', 'pending')
          AND EXISTS (
            SELECT 1 FROM messages m
            WHERE m.conversation_id = c.id
              AND m.direction = 'inbound'
              AND (r.last_read_at IS NULL OR m.created_at > r.last_read_at)
          )`,
      this.prisma.message.count({
        where: { tenantId: workspaceId, direction: 'inbound', createdAt: { gte: since } },
      }),
      this.prisma.message.count({
        where: {
          tenantId: workspaceId,
          direction: 'outbound',
          source: 'ai',
          createdAt: { gte: since },
        },
      }),
      this.prisma.message.count({
        where: {
          tenantId: workspaceId,
          direction: 'outbound',
          source: 'agent',
          createdAt: { gte: since },
        },
      }),
      this.prisma.lead.count({ where: { tenantId: workspaceId } }),
      this.prisma.lead.count({ where: { tenantId: workspaceId, createdAt: { gte: since } } }),
      this.prisma.lead.count({ where: { tenantId: workspaceId, status: 'qualified' } }),
      this.prisma.lead.count({ where: { tenantId: workspaceId, status: 'won' } }),
      this.prisma.channel.findMany({
        where: { tenantId: workspaceId, status: { not: 'disconnected' } },
        select: { provider: true, status: true },
      }),
      this.prisma.knowledgeEntry.count({ where: { tenantId: workspaceId, state: 'approved' } }),
      this.prisma.knowledgeEntry.count({ where: { tenantId: workspaceId, state: 'draft' } }),
      this.prisma.externalSystem.count({ where: { tenantId: workspaceId, status: 'active' } }),
      this.prisma.actionDefinition.count({ where: { tenantId: workspaceId, isEnabled: true } }),
      this.prisma.actionExecution.count({
        where: { tenantId: workspaceId, createdAt: { gte: since } },
      }),
      this.prisma.actionExecution.count({
        where: { tenantId: workspaceId, status: 'completed', createdAt: { gte: since } },
      }),
      this.prisma.approvalRequest.count({ where: { tenantId: workspaceId, status: 'pending' } }),
    ]);

    let whatsappCount = 0;
    let messengerCount = 0;
    let errorCount = 0;
    for (const ch of channels) {
      if (ch.provider === 'whatsapp') {
        whatsappCount += 1;
      } else if (ch.provider === 'messenger') {
        messengerCount += 1;
      }
      if (ch.status === 'needs_attention') {
        errorCount += 1;
      }
    }

    return {
      windowDays,
      conversations: {
        openCount,
        pendingCount,
        closedCount,
        unreadConversationsCount: unreadRows[0]?.conversations ?? 0,
        inboundMessagesWindow,
        aiRepliesWindow,
        agentRepliesWindow,
        aiPausedCount,
      },
      leads: {
        totalCount: totalLeads,
        newInWindowCount: newLeadsInWindowCount,
        qualifiedCount: qualifiedLeadsCount,
        wonCount: wonLeadsCount,
      },
      channels: {
        connectedCount: channels.length,
        whatsappCount,
        messengerCount,
        errorCount,
      },
      knowledge: {
        approvedCount: approvedKnowledgeCount,
        draftCount: draftKnowledgeCount,
      },
      copilot: {
        connectedSystemsCount,
        enabledActionsCount,
        executionsWindow,
        completedExecutionsWindow,
        pendingApprovalsCount,
      },
    };
  }
}
