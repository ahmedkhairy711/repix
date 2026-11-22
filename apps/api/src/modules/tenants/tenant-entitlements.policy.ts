import {
  PLAN_TIER_ENTITLEMENTS,
  PlanTier,
  WorkspaceAccessState,
  WorkspaceStatus,
  type WorkspaceEntitlementsDto,
  type WorkspaceSubscriptionSnapshotDto,
} from '@repix/contracts';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const TRIAL_EXPIRING_WARNING_DAYS = 7;

export interface TenantSubscriptionFields {
  status: WorkspaceStatus;
  planTier?: PlanTier | null;
  trialEndsAt?: Date | null;
  statusReason?: string | null;
}

export function getEntitlementsForPlan(planTier: PlanTier): WorkspaceEntitlementsDto {
  return PLAN_TIER_ENTITLEMENTS[planTier];
}

export function evaluateTenantSubscription(
  tenant: TenantSubscriptionFields,
  now: Date = new Date(),
): WorkspaceSubscriptionSnapshotDto {
  const planTier = tenant.planTier ?? PlanTier.Trial;
  const trialEndsAt = tenant.trialEndsAt ?? null;
  const statusReason = tenant.statusReason ?? null;
  const entitlements = getEntitlementsForPlan(planTier);

  if (tenant.status === WorkspaceStatus.Suspended) {
    return {
      status: WorkspaceStatus.Suspended,
      planTier,
      trialEndsAt: trialEndsAt ? trialEndsAt.toISOString() : null,
      statusReason,
      accessState: WorkspaceAccessState.Suspended,
      daysRemaining: null,
      entitlements,
    };
  }

  if (planTier === PlanTier.Trial && trialEndsAt !== null) {
    const diffMs = trialEndsAt.getTime() - now.getTime();
    if (diffMs <= 0) {
      return {
        status: WorkspaceStatus.Active,
        planTier,
        trialEndsAt: trialEndsAt.toISOString(),
        statusReason,
        accessState: WorkspaceAccessState.TrialExpired,
        daysRemaining: 0,
        entitlements,
      };
    }

    const daysRemaining = Math.ceil(diffMs / MS_PER_DAY);
    const accessState =
      daysRemaining <= TRIAL_EXPIRING_WARNING_DAYS
        ? WorkspaceAccessState.TrialExpiring
        : WorkspaceAccessState.Active;

    return {
      status: WorkspaceStatus.Active,
      planTier,
      trialEndsAt: trialEndsAt.toISOString(),
      statusReason,
      accessState,
      daysRemaining,
      entitlements,
    };
  }

  return {
    status: WorkspaceStatus.Active,
    planTier,
    trialEndsAt: trialEndsAt ? trialEndsAt.toISOString() : null,
    statusReason,
    accessState: WorkspaceAccessState.Active,
    daysRemaining: null,
    entitlements,
  };
}

export function isPlatformAdminEmail(email: string, allowlist: readonly string[]): boolean {
  if (allowlist.length === 0) {
    return false;
  }
  const normalized = email.trim().toLowerCase();
  return normalized.length > 0 && allowlist.includes(normalized);
}

export function computeExtendedTrialDate(
  currentTrialEndsAt: Date | null,
  addDays: number,
  now: Date = new Date(),
): Date {
  const anchorMs =
    currentTrialEndsAt && currentTrialEndsAt.getTime() > now.getTime()
      ? currentTrialEndsAt.getTime()
      : now.getTime();
  return new Date(anchorMs + addDays * MS_PER_DAY);
}
