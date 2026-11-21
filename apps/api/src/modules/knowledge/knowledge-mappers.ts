import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  AuthErrorCode,
  KNOWLEDGE_ENTRY_TYPES,
  TenantRole,
  type KnowledgeEntryDto,
  type KnowledgeEntryType,
  type KnowledgeTyped,
  type KnowledgeTypedWithPending,
} from '@repix/contracts';
import type { Prisma } from '../../generated/prisma/client.js';
import { closureStatus } from './closure-status.js';
import { validateEntry } from './knowledge-content.policy.js';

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

export function knowledgeNotFound(): NotFoundException {
  return new NotFoundException({
    code: AuthErrorCode.KnowledgeEntryNotFound,
    message: 'Knowledge entry not found.',
  });
}

export function knowledgeVersionConflict(): ConflictException {
  return new ConflictException({
    code: AuthErrorCode.KnowledgeVersionConflict,
    message: 'This entry changed. Review the latest version.',
  });
}

export function knowledgeInvalidTransition(): ConflictException {
  return new ConflictException({
    code: AuthErrorCode.KnowledgeInvalidTransition,
    message: 'This action is not available for the entry right now.',
  });
}

export function knowledgeLimitReached(): ConflictException {
  return new ConflictException({
    code: AuthErrorCode.KnowledgeLimitReached,
    message: 'The workspace has reached its knowledge limit. Archive entries to make room.',
  });
}

export function knowledgeBranchInvalid(): UnprocessableEntityException {
  return new UnprocessableEntityException({
    code: AuthErrorCode.KnowledgeBranchInvalid,
    message: 'Choose an active branch of this workspace.',
  });
}

/** Validates stored or submitted content for the entry type, or throws. */
export function readKnowledgeEntry(
  type: KnowledgeEntryType,
  content: unknown,
  stored: boolean,
): KnowledgeTyped {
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
export function closureColumns(entry: KnowledgeTyped): {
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
export function latestOf(entry: KnowledgeTypedWithPending, pending: boolean): KnowledgeTyped {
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
export function withPending(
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

export function knowledgeDisplayName(entry: KnowledgeTyped): string {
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

export function knowledgeTypeOrder(type: KnowledgeEntryType): number {
  return KNOWLEDGE_ENTRY_TYPES.indexOf(type);
}

function branchNameOf(content: unknown): string | null {
  const branch = readKnowledgeEntry('branch', content, true);
  return branch.type === 'branch' ? branch.content.name : null;
}

export function toKnowledgeEntryDto(
  row: KnowledgeRow,
  viewer: KnowledgeViewer,
  today: string,
): KnowledgeEntryDto {
  const entry = readKnowledgeEntry(row.type, row.content, true);
  const showPending = viewer.role !== TenantRole.Agent && row.pendingContent !== null;
  const pending = showPending ? readKnowledgeEntry(row.type, row.pendingContent, true) : null;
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
