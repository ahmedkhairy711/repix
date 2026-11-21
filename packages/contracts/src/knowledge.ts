/** Business knowledge base contracts (`013-knowledge-base`). */
import type { WeeklyHours } from './business.js';

export const KnowledgeEntryType = {
  Service: 'service',
  Faq: 'faq',
  Policy: 'policy',
  Branch: 'branch',
  Closure: 'closure',
} as const;
export type KnowledgeEntryType = (typeof KnowledgeEntryType)[keyof typeof KnowledgeEntryType];
export const KNOWLEDGE_ENTRY_TYPES = Object.values(KnowledgeEntryType);

export const KnowledgeEntryState = {
  Draft: 'draft',
  Approved: 'approved',
  Archived: 'archived',
} as const;
export type KnowledgeEntryState = (typeof KnowledgeEntryState)[keyof typeof KnowledgeEntryState];
export const KNOWLEDGE_ENTRY_STATES = Object.values(KnowledgeEntryState);

export const PolicyKind = {
  Booking: 'booking',
  Cancellation: 'cancellation',
  Delivery: 'delivery',
  Returns: 'returns',
  Payment: 'payment',
  Other: 'other',
} as const;
export type PolicyKind = (typeof PolicyKind)[keyof typeof PolicyKind];
export const POLICY_KINDS = Object.values(PolicyKind);

export const ClosureStatus = {
  Upcoming: 'upcoming',
  Active: 'active',
  Past: 'past',
} as const;
export type ClosureStatus = (typeof ClosureStatus)[keyof typeof ClosureStatus];

/** Amounts are integer piastres (1 EGP = 100). Currency is Egyptian pounds. */
export type ServicePrice =
  | { kind: 'fixed'; amountMinor: number }
  | { kind: 'from'; amountMinor: number }
  | { kind: 'range'; minMinor: number; maxMinor: number }
  | { kind: 'on_request' };
export type PriceKind = ServicePrice['kind'];
export const PRICE_KINDS: readonly PriceKind[] = ['fixed', 'from', 'range', 'on_request'];

export type ServiceContent = {
  name: string;
  description: string | null;
  group: string | null;
  durationMinutes: number | null;
  price: ServicePrice;
};

export type FaqContent = {
  question: string;
  answer: string;
};

export type PolicyContent = {
  kind: PolicyKind;
  title: string;
  body: string;
};

export type BranchContent = {
  name: string;
  area: string;
  streetAddress: string | null;
  mapLink: string | null;
  phone: string | null;
  /** Null means the branch keeps the main location's hours. */
  workingHours: WeeklyHours | null;
};

export type ClosureContent = {
  title: string;
  /** `YYYY-MM-DD`, inclusive, in the workspace timezone. */
  startsOn: string;
  endsOn: string;
  /** Null applies to the whole business. */
  branchId: string | null;
};

export interface KnowledgeContentByType {
  service: ServiceContent;
  faq: FaqContent;
  policy: PolicyContent;
  branch: BranchContent;
  closure: ClosureContent;
}

/** An entry's type and content, kept together so the content shape follows the type. */
export type KnowledgeTyped = {
  [K in KnowledgeEntryType]: { type: K; content: KnowledgeContentByType[K] };
}[KnowledgeEntryType];
export type KnowledgeContent = KnowledgeContentByType[KnowledgeEntryType];

export const KNOWLEDGE_ENTRY_LIMIT = 1000;
export const KNOWLEDGE_BRANCH_LIMIT = 20;
export const KNOWLEDGE_ARCHIVED_LIST_LIMIT = 100;
export const KNOWLEDGE_PREVIEW_RESULTS = 5;
export const KNOWLEDGE_PREVIEW_CLOSURE_DAYS = 30;
export const KNOWLEDGE_QUESTION_MAX_LENGTH = 500;
export const KNOWLEDGE_SEARCH_MAX_LENGTH = 100;
export const KNOWLEDGE_MAX_PRICE_MINOR = 1_000_000_000;
export const KNOWLEDGE_MAX_CLOSURE_DAYS = 366;

export const KNOWLEDGE_LIMITS = {
  name: { min: 2, max: 120 },
  title: { min: 2, max: 120 },
  description: { max: 1000 },
  group: { max: 60 },
  durationMinutes: { min: 1, max: 1440 },
  question: { min: 5, max: 300 },
  answer: { min: 1, max: 2000 },
  policyBody: { min: 1, max: 3000 },
  area: { min: 1, max: 120 },
  streetAddress: { max: 250 },
} as const;

/** Field error codes in `details` (keys like `content.name`); hours and phone reuse the business codes. */
export const KnowledgeFieldError = {
  InvalidContent: 'INVALID_CONTENT',
  TextLength: 'TEXT_LENGTH',
  InvalidKind: 'INVALID_KIND',
  InvalidPrice: 'INVALID_PRICE',
  PriceRangeOrder: 'PRICE_RANGE_ORDER',
  InvalidDuration: 'INVALID_DURATION',
  InvalidDate: 'INVALID_DATE',
  DateOrder: 'DATE_ORDER',
  DateSpan: 'DATE_SPAN',
} as const;
export type KnowledgeFieldError = (typeof KnowledgeFieldError)[keyof typeof KnowledgeFieldError];

/** Type, content, and pending changes of the same shape, kept together. */
export type KnowledgeTypedWithPending = {
  [K in KnowledgeEntryType]: {
    type: K;
    content: KnowledgeContentByType[K];
    /** Always null for Agents. */
    pendingContent: KnowledgeContentByType[K] | null;
  };
}[KnowledgeEntryType];

export type KnowledgeEntryDto = KnowledgeTypedWithPending & {
  id: string;
  state: KnowledgeEntryState;
  version: number;
  /** Closures only. */
  closureStatus: ClosureStatus | null;
  /** Closures on one branch: that branch's name. Null for the whole business and other types. */
  branchName: string | null;
  createdByName: string | null;
  updatedByName: string | null;
  approvedByName: string | null;
  pendingByName: string | null;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  pendingAt: string | null;
};

export interface KnowledgeListDto {
  items: KnowledgeEntryDto[];
  counts: { active: number; limit: number; branches: number; branchLimit: number };
}

export interface KnowledgeListQuery {
  type?: KnowledgeEntryType;
  state?: KnowledgeEntryState;
  q?: string;
}

export type CreateKnowledgeEntryInput = KnowledgeTyped & { approve?: boolean };

export interface UpdateKnowledgeEntryInput {
  content: KnowledgeContent;
  expectedVersion: number;
}

export interface KnowledgeActionInput {
  expectedVersion: number;
}

export interface KnowledgePreviewInput {
  question: string;
}

export interface KnowledgePreviewMatchDto {
  entry: KnowledgeEntryDto;
  matchedTerms: string[];
}

export interface KnowledgePreviewDto {
  /** Normalised question terms that were searched. */
  terms: string[];
  /** Best first, at most `KNOWLEDGE_PREVIEW_RESULTS`. */
  matches: KnowledgePreviewMatchDto[];
  /** Approved closures active today or within `KNOWLEDGE_PREVIEW_CLOSURE_DAYS`. */
  closures: KnowledgeEntryDto[];
}

export interface SeedSampleKnowledgeResultDto {
  createdCount: number;
  skipped: boolean;
}
