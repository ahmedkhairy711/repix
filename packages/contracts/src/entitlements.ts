import type { LanguageCode } from './auth.js';

/** Workspace subscription tier (`043-trial-entitlements-and-kill-switch`). */
export const PlanTier = {
  Trial: 'trial',
  Starter: 'starter',
  Growth: 'growth',
  Enterprise: 'enterprise',
} as const;
export type PlanTier = (typeof PlanTier)[keyof typeof PlanTier];

/** Workspace operational status (`active` vs manual Kill Switch `suspended`). */
export const WorkspaceStatus = {
  Active: 'active',
  Suspended: 'suspended',
} as const;
export type WorkspaceStatus = (typeof WorkspaceStatus)[keyof typeof WorkspaceStatus];

/** Effective workspace access state evaluated server-side from status + planTier + trialEndsAt. */
export const WorkspaceAccessState = {
  Active: 'active',
  TrialExpiring: 'trial_expiring',
  TrialExpired: 'trial_expired',
  Suspended: 'suspended',
} as const;
export type WorkspaceAccessState = (typeof WorkspaceAccessState)[keyof typeof WorkspaceAccessState];

export interface WorkspaceEntitlementsDto {
  maxExternalSystems: number;
  maxActions: number;
  maxKnowledgeEntries: number;
  maxMembers: number;
  maxMonthlyAiTokens: number;
}

/**
 * Default per-tier Beta / SaaS entitlements.
 * Trial uses generous Beta limits (2 CRMs, 25 actions, 150 KB entries, 5 members, 500K tokens/mo).
 */
export const PLAN_TIER_ENTITLEMENTS: Record<PlanTier, WorkspaceEntitlementsDto> = {
  trial: {
    maxExternalSystems: 2,
    maxActions: 25,
    maxKnowledgeEntries: 150,
    maxMembers: 5,
    maxMonthlyAiTokens: 500_000,
  },
  starter: {
    maxExternalSystems: 5,
    maxActions: 60,
    maxKnowledgeEntries: 500,
    maxMembers: 15,
    maxMonthlyAiTokens: 2_000_000,
  },
  growth: {
    maxExternalSystems: 15,
    maxActions: 200,
    maxKnowledgeEntries: 2_000,
    maxMembers: 50,
    maxMonthlyAiTokens: 10_000_000,
  },
  enterprise: {
    maxExternalSystems: 100,
    maxActions: 1_000,
    maxKnowledgeEntries: 10_000,
    maxMembers: 500,
    maxMonthlyAiTokens: 50_000_000,
  },
};

export interface WorkspaceSubscriptionSnapshotDto {
  status: WorkspaceStatus;
  planTier: PlanTier;
  trialEndsAt: string | null;
  statusReason: string | null;
  accessState: WorkspaceAccessState;
  daysRemaining: number | null;
  entitlements: WorkspaceEntitlementsDto;
}

export interface PlatformAdminWorkspaceCountsDto {
  members: number;
  externalSystems: number;
  actions: number;
  knowledgeEntries: number;
  aiRequestsThisMonth: number;
}

export interface PlatformAdminWorkspaceDto {
  id: string;
  name: string;
  slug: string;
  defaultLanguage: LanguageCode;
  ownerEmail: string | null;
  ownerName: string | null;
  status: WorkspaceStatus;
  planTier: PlanTier;
  trialEndsAt: string | null;
  statusReason: string | null;
  accessState: WorkspaceAccessState;
  daysRemaining: number | null;
  createdAt: string;
  counts: PlatformAdminWorkspaceCountsDto;
}

export interface PlatformAdminWorkspaceListResponseDto {
  items: PlatformAdminWorkspaceDto[];
}

export interface UpdateTenantSubscriptionInput {
  planTier?: PlanTier;
  status?: WorkspaceStatus;
  /** Exact ISO timestamp, or `null` to clear trial expiry (unlimited pilot). */
  trialEndsAt?: string | null;
  /** Convenience delta from max(now, current trialEndsAt), e.g. 14 or 30 days. */
  extendTrialDays?: number;
  statusReason?: string | null;
}
