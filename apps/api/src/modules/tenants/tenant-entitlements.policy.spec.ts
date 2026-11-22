import { PlanTier, WorkspaceAccessState, WorkspaceStatus } from '@repix/contracts';
import { describe, expect, it } from 'vitest';
import {
  computeExtendedTrialDate,
  evaluateTenantSubscription,
  isPlatformAdminEmail,
} from './tenant-entitlements.policy.js';

const NOW = new Date('2026-11-22T12:00:00.000Z');

describe('evaluateTenantSubscription', () => {
  it('marks suspended tenants as suspended regardless of plan or trial date', () => {
    const snap = evaluateTenantSubscription(
      {
        status: WorkspaceStatus.Suspended,
        planTier: PlanTier.Growth,
        trialEndsAt: null,
        statusReason: 'Billing paused',
      },
      NOW,
    );

    expect(snap.accessState).toBe(WorkspaceAccessState.Suspended);
    expect(snap.statusReason).toBe('Billing paused');
    expect(snap.daysRemaining).toBeNull();
  });

  it('marks active trial with >7 days left as active with Beta limits', () => {
    const snap = evaluateTenantSubscription(
      {
        status: WorkspaceStatus.Active,
        planTier: PlanTier.Trial,
        trialEndsAt: new Date('2026-12-22T12:00:00.000Z'),
      },
      NOW,
    );

    expect(snap.accessState).toBe(WorkspaceAccessState.Active);
    expect(snap.daysRemaining).toBe(30);
    expect(snap.entitlements).toEqual({
      maxExternalSystems: 2,
      maxActions: 25,
      maxKnowledgeEntries: 150,
      maxMembers: 5,
      maxMonthlyAiTokens: 500_000,
    });
  });

  it('marks trial with <=7 days remaining as trial_expiring', () => {
    const snap = evaluateTenantSubscription(
      {
        status: WorkspaceStatus.Active,
        planTier: PlanTier.Trial,
        trialEndsAt: new Date('2026-11-27T12:00:00.000Z'),
      },
      NOW,
    );

    expect(snap.accessState).toBe(WorkspaceAccessState.TrialExpiring);
    expect(snap.daysRemaining).toBe(5);
  });

  it('marks trial whose trialEndsAt has passed as trial_expired', () => {
    const snap = evaluateTenantSubscription(
      {
        status: WorkspaceStatus.Active,
        planTier: PlanTier.Trial,
        trialEndsAt: new Date('2026-11-22T11:59:59.000Z'),
      },
      NOW,
    );

    expect(snap.accessState).toBe(WorkspaceAccessState.TrialExpired);
    expect(snap.daysRemaining).toBe(0);
  });

  it('keeps paid tiers active even if an old trialEndsAt is in the past', () => {
    const snap = evaluateTenantSubscription(
      {
        status: WorkspaceStatus.Active,
        planTier: PlanTier.Growth,
        trialEndsAt: new Date('2026-01-01T00:00:00.000Z'),
      },
      NOW,
    );

    expect(snap.accessState).toBe(WorkspaceAccessState.Active);
    expect(snap.entitlements.maxExternalSystems).toBe(15);
  });
});

describe('isPlatformAdminEmail & computeExtendedTrialDate', () => {
  it('fails closed on empty allowlist and matches case-insensitively', () => {
    expect(isPlatformAdminEmail('founder@repix.ai', [])).toBe(false);
    expect(isPlatformAdminEmail('Founder@Repix.AI ', ['founder@repix.ai'])).toBe(true);
    expect(isPlatformAdminEmail('other@repix.ai', ['founder@repix.ai'])).toBe(false);
  });

  it('extends from max(now, currentTrialEndsAt)', () => {
    const expired = new Date('2026-11-01T12:00:00.000Z');
    const extendedFromExpired = computeExtendedTrialDate(expired, 14, NOW);
    expect(extendedFromExpired.toISOString()).toBe('2026-12-06T12:00:00.000Z');

    const future = new Date('2026-12-01T12:00:00.000Z');
    const extendedFromFuture = computeExtendedTrialDate(future, 14, NOW);
    expect(extendedFromFuture.toISOString()).toBe('2026-12-15T12:00:00.000Z');
  });
});
