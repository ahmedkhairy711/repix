import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  AuthErrorCode,
  KNOWLEDGE_ARCHIVED_LIST_LIMIT,
  KNOWLEDGE_BRANCH_LIMIT,
  KNOWLEDGE_ENTRY_LIMIT,
  KNOWLEDGE_ENTRY_TYPES,
  TenantRole,
} from '@repix/contracts';
import type {
  KnowledgeEntryDto,
  KnowledgeEntryType,
  KnowledgeListDto,
  KnowledgeListQuery,
  KnowledgeTyped,
  KnowledgeTypedWithPending,
} from '@repix/contracts';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import { closureStatus, todayIn } from './closure-status.js';
import { searchTextFor, validateEntry } from './knowledge-content.policy.js';
import { normalizeText } from './text-normalizer.js';

const userName = { select: { fullName: true } } as const;

export const knowledgeInclude = {
  createdByUser: userName,
  updatedByUser: userName,
  approvedByUser: userName,
  pendingByUser: userName,
  branch: { select: { content: true } },
} satisfies Prisma.KnowledgeEntryInclude;

export type KnowledgeRow = Prisma.KnowledgeEntryGetPayload<{ include: typeof knowledgeInclude }>;

/** Who is looking: Agents see approved content only (FR-010). */
export interface KnowledgeViewer {
  role: TenantRole;
  timezone: string;
}

export interface KnowledgeActor {
  userId: string;
  requestId: string | null;
}

type Tx = Prisma.TransactionClient;

function notFound(): NotFoundException {
  return new NotFoundException({
    code: AuthErrorCode.KnowledgeEntryNotFound,
    message: 'Knowledge entry not found.',
  });
}

function versionConflict(): ConflictException {
  return new ConflictException({
    code: AuthErrorCode.KnowledgeVersionConflict,
    message: 'This entry changed. Review the latest version.',
  });
}

function invalidTransition(): ConflictException {
  return new ConflictException({
    code: AuthErrorCode.KnowledgeInvalidTransition,
    message: 'This action is not available for the entry right now.',
  });
}

function limitReached(): ConflictException {
  return new ConflictException({
    code: AuthErrorCode.KnowledgeLimitReached,
    message: 'The workspace has reached its knowledge limit. Archive entries to make room.',
  });
}

function branchInvalid(): UnprocessableEntityException {
  return new UnprocessableEntityException({
    code: AuthErrorCode.KnowledgeBranchInvalid,
    message: 'Choose an active branch of this workspace.',
  });
}

/** Validates stored or submitted content for the entry type, or throws. */
function readEntry(type: KnowledgeEntryType, content: unknown, stored: boolean): KnowledgeTyped {
  const result = validateEntry(type, content);
  if (result.ok) {
    return result.entry;
  }
  if (stored) {
    throw new InternalServerErrorException({
      code: AuthErrorCode.InternalError,
      message: 'Stored knowledge could not be read.',
    });
  }
  throw new BadRequestException({
    code: AuthErrorCode.ValidationError,
    message: 'Request validation failed.',
    details: result.details,
  });
}

function toDate(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

/** Closure columns follow the in-use content; other types keep them null (DB check). */
function closureColumns(entry: KnowledgeTyped): {
  startsOn: Date | null;
  endsOn: Date | null;
  branchEntryId: string | null;
} {
  return entry.type === 'closure'
    ? {
        startsOn: toDate(entry.content.startsOn),
        endsOn: toDate(entry.content.endsOn),
        branchEntryId: entry.content.branchId,
      }
    : { startsOn: null, endsOn: null, branchEntryId: null };
}

/** The approved content, or the pending changes when `pending` is set and there are some. */
function latestOf(entry: KnowledgeTypedWithPending, pending: boolean): KnowledgeTyped {
  switch (entry.type) {
    case 'service':
      return { type: entry.type, content: (pending && entry.pendingContent) || entry.content };
    case 'faq':
      return { type: entry.type, content: (pending && entry.pendingContent) || entry.content };
    case 'policy':
      return { type: entry.type, content: (pending && entry.pendingContent) || entry.content };
    case 'branch':
      return { type: entry.type, content: (pending && entry.pendingContent) || entry.content };
    case 'closure':
      return { type: entry.type, content: (pending && entry.pendingContent) || entry.content };
    default: {
      const unreachable: never = entry;
      return unreachable;
    }
  }
}

/** Pairs content with pending changes of the same type. */
function withPending(
  entry: KnowledgeTyped,
  pending: KnowledgeTyped | null,
): KnowledgeTypedWithPending {
  switch (entry.type) {
    case 'service':
      return { ...entry, pendingContent: pending?.type === 'service' ? pending.content : null };
    case 'faq':
      return { ...entry, pendingContent: pending?.type === 'faq' ? pending.content : null };
    case 'policy':
      return { ...entry, pendingContent: pending?.type === 'policy' ? pending.content : null };
    case 'branch':
      return { ...entry, pendingContent: pending?.type === 'branch' ? pending.content : null };
    case 'closure':
      return { ...entry, pendingContent: pending?.type === 'closure' ? pending.content : null };
    default: {
      const unreachable: never = entry;
      return unreachable;
    }
  }
}

function displayName(entry: KnowledgeTyped): string {
  switch (entry.type) {
    case 'service':
    case 'branch':
      return entry.content.name;
    case 'faq':
      return entry.content.question;
    case 'policy':
    case 'closure':
      return entry.content.title;
    default: {
      const unreachable: never = entry;
      return unreachable;
    }
  }
}

function branchNameOf(content: unknown): string | null {
  const branch = readEntry('branch', content, true);
  return branch.type === 'branch' ? branch.content.name : null;
}

function typeOrder(type: KnowledgeEntryType): number {
  return KNOWLEDGE_ENTRY_TYPES.indexOf(type);
}

@Injectable()
export class KnowledgeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Maps a row for a viewer. Exported for the search service. */
  toDto(row: KnowledgeRow, viewer: KnowledgeViewer, today: string): KnowledgeEntryDto {
    const entry = readEntry(row.type, row.content, true);
    const showPending = viewer.role !== TenantRole.Agent && row.pendingContent !== null;
    const pending = showPending ? readEntry(row.type, row.pendingContent, true) : null;
    return {
      ...withPending(entry, pending),
      id: row.id,
      state: row.state,
      version: row.version,
      closureStatus:
        entry.type === 'closure'
          ? closureStatus(entry.content.startsOn, entry.content.endsOn, today)
          : null,
      branchName: row.branch ? branchNameOf(row.branch.content) : null,
      createdByName: row.createdByUser?.fullName ?? null,
      updatedByName: row.updatedByUser?.fullName ?? null,
      approvedByName: row.approvedByUser?.fullName ?? null,
      pendingByName: row.pendingByUser?.fullName ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      approvedAt: row.approvedAt?.toISOString() ?? null,
      pendingAt: row.pendingAt?.toISOString() ?? null,
    };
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
          typeOrder(a.type) - typeOrder(b.type) ||
          displayName(a).localeCompare(displayName(b), 'ar'),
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
      throw notFound();
    }
    return this.toDto(row, viewer, todayIn(viewer.timezone));
  }

  async create(
    tenantId: string,
    actor: KnowledgeActor,
    viewer: KnowledgeViewer,
    input: { type: KnowledgeEntryType; content: unknown; approve?: boolean },
  ): Promise<KnowledgeEntryDto> {
    const entry = readEntry(input.type, input.content, false);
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
      const entry = readEntry(row.type, input.content, false);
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
        throw invalidTransition();
      }
      const entry = readEntry(row.type, source, true);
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
        throw invalidTransition();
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
        throw invalidTransition();
      }
      const entry = readEntry(row.type, row.pendingContent ?? row.content, true);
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
        throw invalidTransition();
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
      throw notFound();
    }
    return row;
  }

  private assertVersion(row: { version: number }, expectedVersion: number): void {
    if (row.version !== expectedVersion) {
      throw versionConflict();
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
      throw versionConflict();
    }
  }

  private async assertCapacity(tx: Tx, tenantId: string, type: KnowledgeEntryType): Promise<void> {
    const active = await tx.knowledgeEntry.count({
      where: { tenantId, state: { not: 'archived' } },
    });
    if (active >= KNOWLEDGE_ENTRY_LIMIT) {
      throw limitReached();
    }
    if (type === 'branch') {
      const branches = await tx.knowledgeEntry.count({
        where: { tenantId, type: 'branch', state: { not: 'archived' } },
      });
      if (branches >= KNOWLEDGE_BRANCH_LIMIT) {
        throw limitReached();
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
      throw branchInvalid();
    }
    const content = readEntry('branch', branch.content, true);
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
        // The type only: entry text never goes into the audit log.
        metadata: { type },
      },
      tx,
    );
  }
}
