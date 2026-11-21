/** Deterministic effect of an `ActionPolicyRule` (`016-policy-and-approvals`). */
export const PolicyRuleEffect = {
  Allow: 'allow',
  Confirm: 'confirm',
  RequireApproval: 'require_approval',
  Deny: 'deny',
} as const;
export type PolicyRuleEffect = (typeof PolicyRuleEffect)[keyof typeof PolicyRuleEffect];

export const PolicyOperator = {
  Eq: 'eq',
  Neq: 'neq',
  Gt: 'gt',
  Gte: 'gte',
  Lt: 'lt',
  Lte: 'lte',
  In: 'in',
  NotIn: 'not_in',
} as const;
export type PolicyOperator = (typeof PolicyOperator)[keyof typeof PolicyOperator];

export const PolicyDecisionOutcome = {
  AutoExecute: 'auto_execute',
  RequireUserConfirm: 'require_user_confirm',
  RequireManagerApproval: 'require_manager_approval',
  Deny: 'deny',
} as const;
export type PolicyDecisionOutcome =
  (typeof PolicyDecisionOutcome)[keyof typeof PolicyDecisionOutcome];

export const ApprovalRequestStatus = {
  Pending: 'pending',
  Approved: 'approved',
  Rejected: 'rejected',
  Expired: 'expired',
} as const;
export type ApprovalRequestStatus =
  (typeof ApprovalRequestStatus)[keyof typeof ApprovalRequestStatus];

export interface PolicyConditionDto {
  /** Dotted path e.g. `input.discount_pct` or `user.attributes.branch_id`. */
  field: string;
  operator: PolicyOperator;
  value: string | number | boolean | string[];
}

export interface ActionPolicyRuleDto {
  id: string;
  actionId: string;
  name: string;
  conditions: PolicyConditionDto[];
  effect: PolicyRuleEffect;
  approverRoles: string[];
  priority: number;
  isEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateActionPolicyRuleInput {
  name: string;
  conditions: PolicyConditionDto[];
  effect: PolicyRuleEffect;
  approverRoles?: string[];
  priority?: number;
  isEnabled?: boolean;
}

export interface ApprovalRequestDto {
  id: string;
  systemId: string;
  actionId: string;
  actionSlug: string;
  actionDisplayNameAr: string;
  actionDisplayNameEn: string;
  executionId: string;
  requestedByExternalUserId: string;
  requestedByName: string | null;
  requiredApproverRoles: string[];
  summaryText: string;
  redactedPayloadJson: Record<string, unknown>;
  status: ApprovalRequestStatus;
  decidedByExternalUserId: string | null;
  decidedByWorkspaceUserId: string | null;
  decisionReason: string | null;
  decidedAt: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface DecideApprovalInput {
  decision: 'approve' | 'reject';
  reason?: string;
}
