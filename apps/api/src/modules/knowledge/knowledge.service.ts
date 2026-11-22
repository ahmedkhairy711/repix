import { ConflictException, Injectable } from '@nestjs/common';
import {
  AuthErrorCode,
  KNOWLEDGE_ARCHIVED_LIST_LIMIT,
  KNOWLEDGE_BRANCH_LIMIT,
  KNOWLEDGE_ENTRY_LIMIT,
  TenantRole,
  type KnowledgeEntryDto,
  type KnowledgeEntryType,
  type KnowledgeListDto,
  type KnowledgeListQuery,
  type KnowledgeTyped,
} from '@repix/contracts';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import { evaluateTenantSubscription } from '../tenants/tenant-entitlements.policy.js';
import { todayIn } from './closure-status.js';
import { searchTextFor } from './knowledge-content.policy.js';
import {
  closureColumns,
  knowledgeBranchInvalid,
  knowledgeDisplayName,
  knowledgeInclude,
  knowledgeInvalidTransition,
  knowledgeLimitReached,
  knowledgeNotFound,
  knowledgeTypeOrder,
  knowledgeVersionConflict,
  latestOf,
  readKnowledgeEntry,
  toKnowledgeEntryDto,
  type KnowledgeActor,
  type KnowledgeRow,
  type KnowledgeViewer,
} from './knowledge-mappers.js';
import { normalizeText } from './text-normalizer.js';

export { knowledgeInclude };
export type { KnowledgeActor, KnowledgeRow, KnowledgeViewer };

type Tx = Prisma.TransactionClient;

@Injectable()
export class KnowledgeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Maps a row for a viewer. Exported for the search service. */
  toDto(row: KnowledgeRow, viewer: KnowledgeViewer, today: string): KnowledgeEntryDto {
    return toKnowledgeEntryDto(row, viewer, today);
  }

  async hasApprovedEntry(tenantId: string): Promise<boolean> {
    const found = await this.prisma.knowledgeEntry.findFirst({
      where: { tenantId, state: 'approved' },
      select: { id: true },
    });
    return found !== null;
  }

  async list(
    tenantId: string,
    viewer: KnowledgeViewer,
    query: KnowledgeListQuery,
  ): Promise<KnowledgeListDto> {
    const isAgent = viewer.role === TenantRole.Agent;
    const archived = !isAgent && query.state === 'archived';
    let stateFilter: Prisma.KnowledgeEntryWhereInput['state'];
    if (isAgent) {
      stateFilter = 'approved';
    } else if (query.state) {
      stateFilter = query.state;
    } else {
      stateFilter = { in: ['draft', 'approved'] };
    }

    const [rows, active, branches] = await Promise.all([
      this.prisma.knowledgeEntry.findMany({
        where: { tenantId, state: stateFilter, ...(query.type ? { type: query.type } : {}) },
        include: knowledgeInclude,
        orderBy: archived ? [{ archivedAt: 'desc' }, { id: 'desc' }] : [{ createdAt: 'asc' }],
        ...(archived ? { take: KNOWLEDGE_ARCHIVED_LIST_LIMIT } : {}),
      }),
      this.prisma.knowledgeEntry.count({ where: { tenantId, state: { not: 'archived' } } }),
      this.prisma.knowledgeEntry.count({
        where: { tenantId, type: 'branch', state: { not: 'archived' } },
      }),
    ]);

    const today = todayIn(viewer.timezone);
    let items = rows.map((row) => this.toDto(row, viewer, today));

    const needle = query.q ? normalizeText(query.q) : '';
    if (needle) {
      items = items.filter((item) => {
        const texts = [searchTextFor(latestOf(item, false))];
        if (item.pendingContent) {
          texts.push(searchTextFor(latestOf(item, true)));
        }
        return texts.some((text) => text.includes(needle));
      });
    }
    if (!archived) {
      items.sort(
        (a, b) =>
          knowledgeTypeOrder(a.type) - knowledgeTypeOrder(b.type) ||
          knowledgeDisplayName(a).localeCompare(knowledgeDisplayName(b), 'ar'),
      );
    }

    return {
      items,
      counts: {
        active,
        limit: KNOWLEDGE_ENTRY_LIMIT,
        branches,
        branchLimit: KNOWLEDGE_BRANCH_LIMIT,
      },
    };
  }

  async get(
    tenantId: string,
    entryId: string,
    viewer: KnowledgeViewer,
  ): Promise<KnowledgeEntryDto> {
    const row = await this.prisma.knowledgeEntry.findFirst({
      where: {
        id: entryId,
        tenantId,
        ...(viewer.role === TenantRole.Agent ? { state: 'approved' as const } : {}),
      },
      include: knowledgeInclude,
    });
    if (!row) {
      throw knowledgeNotFound();
    }
    return this.toDto(row, viewer, todayIn(viewer.timezone));
  }

  async create(
    tenantId: string,
    actor: KnowledgeActor,
    viewer: KnowledgeViewer,
    input: { type: KnowledgeEntryType; content: unknown; approve?: boolean },
  ): Promise<KnowledgeEntryDto> {
    const entry = readKnowledgeEntry(input.type, input.content, false);
    const approve = input.approve === true;
    const id = await this.prisma.$transaction(async (tx) => {
      await this.assertCapacity(tx, tenantId, entry.type);
      const branchName = await this.branchNameFor(tx, tenantId, entry);
      const now = new Date();
      const created = await tx.knowledgeEntry.create({
        data: {
          tenantId,
          type: entry.type,
          state: approve ? 'approved' : 'draft',
          content: entry.content,
          searchText: approve ? searchTextFor(entry, { branchName }) : '',
          ...closureColumns(entry),
          createdByUserId: actor.userId,
          updatedByUserId: actor.userId,
          ...(approve ? { approvedByUserId: actor.userId, approvedAt: now } : {}),
        },
        select: { id: true },
      });
      if (approve) {
        await this.recordAudit(
          tx,
          AuditAction.KnowledgeEntryApproved,
          tenantId,
          actor,
          created.id,
          entry.type,
        );
      }
      return created.id;
    });
    return this.get(tenantId, id, viewer);
  }

  /** Rewrites a draft, or stores pending changes on an approved entry (FR-005). */
  async update(
    tenantId: string,
    entryId: string,
    actor: KnowledgeActor,
    viewer: KnowledgeViewer,
    input: { content: unknown; expectedVersion: number },
  ): Promise<KnowledgeEntryDto> {
    await this.prisma.$transaction(async (tx) => {
      const row = await this.findRow(tx, tenantId, entryId);
      if (row.state === 'archived') {
        throw new ConflictException({
          code: AuthErrorCode.KnowledgeEntryArchived,
          message: 'Restore this entry before editing it.',
        });
      }
      const entry = readKnowledgeEntry(row.type, input.content, false);
      await this.branchNameFor(tx, tenantId, entry);
      const data: Prisma.KnowledgeEntryUncheckedUpdateManyInput =
        row.state === 'draft'
          ? { content: entry.content, ...closureColumns(entry) }
          : { pendingContent: entry.content, pendingByUserId: actor.userId, pendingAt: new Date() };
      await this.applyVersioned(tx, tenantId, entryId, input.expectedVersion, {
        ...data,
        updatedByUserId: actor.userId,
      });
    });
    return this.get(tenantId, entryId, viewer);
  }

  async approve(
    tenantId: string,
    entryId: string,
    actor: KnowledgeActor,
    viewer: KnowledgeViewer,
    expectedVersion: number,
  ): Promise<KnowledgeEntryDto> {
    await this.prisma.$transaction(async (tx) => {
      const row = await this.findRow(tx, tenantId, entryId);
      this.assertVersion(row, expectedVersion);
      let source: unknown;
      if (row.state === 'draft') {
        source = row.content;
      } else if (row.state === 'approved' && row.pendingContent !== null) {
        source = row.pendingContent;
      } else {
        throw knowledgeInvalidTransition();
      }
      const entry = readKnowledgeEntry(row.type, source, true);
      const branchName = await this.branchNameFor(tx, tenantId, entry);
      await this.applyVersioned(tx, tenantId, entryId, expectedVersion, {
        state: 'approved',
        content: entry.content,
        pendingContent: Prisma.DbNull,
        pendingByUserId: null,
        pendingAt: null,
        searchText: searchTextFor(entry, { branchName }),
        ...closureColumns(entry),
        approvedByUserId: actor.userId,
        approvedAt: new Date(),
        updatedByUserId: actor.userId,
      });
      await this.recordAudit(
        tx,
        AuditAction.KnowledgeEntryApproved,
        tenantId,
        actor,
        entryId,
        row.type,
      );
    });
    return this.get(tenantId, entryId, viewer);
  }

  async discardChanges(
    tenantId: string,
    entryId: string,
    actor: KnowledgeActor,
    viewer: KnowledgeViewer,
    expectedVersion: number,
  ): Promise<KnowledgeEntryDto> {
    await this.prisma.$transaction(async (tx) => {
      const row = await this.findRow(tx, tenantId, entryId);
      this.assertVersion(row, expectedVersion);
      if (row.state !== 'approved' || row.pendingContent === null) {
        throw knowledgeInvalidTransition();
      }
      await this.applyVersioned(tx, tenantId, entryId, expectedVersion, {
        pendingContent: Prisma.DbNull,
        pendingByUserId: null,
        pendingAt: null,
        updatedByUserId: actor.userId,
      });
    });
    return this.get(tenantId, entryId, viewer);
  }

  /** Takes the entry out of use at once. The newest text is kept for a later restore. */
  async archive(
    tenantId: string,
    entryId: string,
    actor: KnowledgeActor,
    viewer: KnowledgeViewer,
    expectedVersion: number,
  ): Promise<KnowledgeEntryDto> {
    await this.prisma.$transaction(async (tx) => {
      const row = await this.findRow(tx, tenantId, entryId);
      this.assertVersion(row, expectedVersion);
      if (row.state === 'archived') {
        throw knowledgeInvalidTransition();
      }
      const entry = readKnowledgeEntry(row.type, row.pendingContent ?? row.content, true);
      await this.applyVersioned(tx, tenantId, entryId, expectedVersion, {
        state: 'archived',
        content: entry.content,
        pendingContent: Prisma.DbNull,
        pendingByUserId: null,
        pendingAt: null,
        searchText: '',
        ...closureColumns(entry),
        archivedAt: new Date(),
        updatedByUserId: actor.userId,
      });
      await this.recordAudit(
        tx,
        AuditAction.KnowledgeEntryArchived,
        tenantId,
        actor,
        entryId,
        row.type,
      );
    });
    return this.get(tenantId, entryId, viewer);
  }

  async restore(
    tenantId: string,
    entryId: string,
    actor: KnowledgeActor,
    viewer: KnowledgeViewer,
    expectedVersion: number,
  ): Promise<KnowledgeEntryDto> {
    await this.prisma.$transaction(async (tx) => {
      const row = await this.findRow(tx, tenantId, entryId);
      this.assertVersion(row, expectedVersion);
      if (row.state !== 'archived') {
        throw knowledgeInvalidTransition();
      }
      await this.assertCapacity(tx, tenantId, row.type);
      await this.applyVersioned(tx, tenantId, entryId, expectedVersion, {
        state: 'draft',
        archivedAt: null,
        updatedByUserId: actor.userId,
      });
      await this.recordAudit(
        tx,
        AuditAction.KnowledgeEntryRestored,
        tenantId,
        actor,
        entryId,
        row.type,
      );
    });
    return this.get(tenantId, entryId, viewer);
  }

  private async findRow(tx: Tx, tenantId: string, entryId: string) {
    const row = await tx.knowledgeEntry.findFirst({ where: { id: entryId, tenantId } });
    if (!row) {
      throw knowledgeNotFound();
    }
    return row;
  }

  private assertVersion(row: { version: number }, expectedVersion: number): void {
    if (row.version !== expectedVersion) {
      throw knowledgeVersionConflict();
    }
  }

  /** Compare-and-set on `version`, so a stale or concurrent change can never land. */
  private async applyVersioned(
    tx: Tx,
    tenantId: string,
    entryId: string,
    expectedVersion: number,
    data: Prisma.KnowledgeEntryUncheckedUpdateManyInput,
  ): Promise<void> {
    const updated = await tx.knowledgeEntry.updateMany({
      where: { id: entryId, tenantId, version: expectedVersion },
      data: { ...data, version: { increment: 1 } },
    });
    if (updated.count === 0) {
      throw knowledgeVersionConflict();
    }
  }

  private async assertCapacity(tx: Tx, tenantId: string, type: KnowledgeEntryType): Promise<void> {
    const [active, tenant] = await Promise.all([
      tx.knowledgeEntry.count({ where: { tenantId, state: { not: 'archived' } } }),
      tx.tenant.findUnique({
        where: { id: tenantId },
        select: { status: true, planTier: true, trialEndsAt: true, statusReason: true },
      }),
    ]);
    const planMax = evaluateTenantSubscription(tenant ?? { status: 'active' }).entitlements
      .maxKnowledgeEntries;
    if (active >= Math.min(KNOWLEDGE_ENTRY_LIMIT, planMax)) {
      throw knowledgeLimitReached();
    }
    if (type === 'branch') {
      const branches = await tx.knowledgeEntry.count({
        where: { tenantId, type: 'branch', state: { not: 'archived' } },
      });
      if (branches >= KNOWLEDGE_BRANCH_LIMIT) {
        throw knowledgeLimitReached();
      }
    }
  }

  /** For a closure on one branch: checks the branch is active in this workspace and returns its name. */
  private async branchNameFor(
    tx: Tx,
    tenantId: string,
    entry: KnowledgeTyped,
  ): Promise<string | null> {
    if (entry.type !== 'closure' || entry.content.branchId === null) {
      return null;
    }
    const branch = await tx.knowledgeEntry.findFirst({
      where: { id: entry.content.branchId, tenantId, type: 'branch', state: { not: 'archived' } },
      select: { content: true },
    });
    if (!branch) {
      throw knowledgeBranchInvalid();
    }
    const content = readKnowledgeEntry('branch', branch.content, true);
    return content.type === 'branch' ? content.content.name : null;
  }

  private recordAudit(
    tx: Tx,
    action: AuditAction,
    tenantId: string,
    actor: KnowledgeActor,
    entryId: string,
    type: KnowledgeEntryType,
  ): Promise<void> {
    return this.audit.record(
      {
        action,
        outcome: 'success',
        tenantId,
        actorUserId: actor.userId,
        targetType: 'knowledge_entry',
        targetId: entryId,
        requestId: actor.requestId,
        metadata: { type },
      },
      tx,
    );
  }
}
