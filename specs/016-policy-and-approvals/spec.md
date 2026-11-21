# Feature Specification: Deterministic Policy Engine & Tiered Approvals

**Feature Branch**: `016-policy-and-approvals`

**Created**: 2026-11-20

**Status**: Draft

**Input**: "Build the deterministic Policy Engine (Pre-LLM RBAC filtering, conditional escalation rules `ActionPolicyRule`, `Tier 0/1/2/3` enforcement, SHA-256 canonical payload commitment, signed `confirmationToken`) and the Tier 2 Manager Approval lifecycle (`ApprovalRequest`) supporting both Repix Dashboard and role-aware Embedded Widget manager approvals."

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Filter Tools Before LLM & Enforce Conditional Escalation Rules (Priority: P1)

Workspace Owners and Admins attach conditional policy rules to any Action Definition (for example, escalating `create_quote` from Tier 1 user confirmation to Tier 2 `sales_manager` approval whenever `input.discount_pct > 10`). At runtime, the deterministic Policy Engine filters out unauthorized or blocked actions before any prompt reaches an LLM, and evaluates rules against the resolved parameters to decide whether an action auto-executes, requires user confirmation, requires manager approval, or is denied.

**Independent Test**: Define a rule escalating `discount_pct > 10` to `sales_manager`, evaluate `discount_pct = 8` (Tier 1 user confirm), evaluate `discount_pct = 15` (Tier 2 manager approval), and verify unauthorized roles never receive restricted actions in the pre-LLM tool list.

### User Story 2 - Cryptographic Payload Commitment for Tier 1 User Confirmation (Priority: P1)

When an action requires user confirmation, the Policy Engine produces a single-use cryptographic confirmation token bound to the exact SHA-256 hash of the resolved canonical payload, tenant, execution ID, and user. If any parameter is altered or the token expires, verification fails deterministically.

**Independent Test**: Issue a confirmation token for `{ discount_pct: 8 }`, verify acceptance with identical payload, and verify rejection on 1-field tampering (`discount_pct: 15`) or expiry.

### User Story 3 - Tier 2 Manager Approval Workflow (Embedded Widget & Dashboard) (Priority: P1)

When an action escalates to Tier 2, a pending Approval Request is created with a 24-hour TTL. Managers whose CRM roles match `requiredApproverRoles` (via Host JWT in the Embedded Widget) or Workspace Owners/Admins (in Repix Dashboard) review the redacted payload summary and approve or reject with a reason. Requesters can never approve their own requests.

**Independent Test**: Create a Tier 2 approval request for `emp_482`, confirm `emp_482` is rejected on self-approval (`403`), confirm a non-manager is rejected (`403`), confirm `sales_manager` approves cleanly, and confirm a second approval attempt fails (`409`).

## Requirements _(mandatory)_

- **FR-001**: All policy rules and approval requests MUST be scoped by `tenant_id` with cross-workspace isolation.
- **FR-002**: `filterPermittedActions` MUST exclude disabled actions, `tier_3_blocked` actions, and any action whose `requiredRoles` or `requiredPermissions` are not met by the actor.
- **FR-003**: `evaluateActionPolicy` MUST be 100% deterministic (no LLM involvement) and support safe comparison operators (`eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `in`, `not_in`) over `input.*` and `user.attributes.*`.
- **FR-004**: Tier 1 confirmation tokens MUST cryptographically bind `(tenantId, executionId, actorUserId, canonicalPayloadSha256, expiresAt)` and verify in constant time.
- **FR-005**: Tier 2 approval requests MUST forbid self-approval, validate approver roles, enforce expiry TTL, prevent double decisions, and write audit entries for every decision.

## Success Criteria _(mandatory)_

- **SC-001**: 100% of tampered Tier 1 payloads and expired confirmation tokens are rejected deterministically.
- **SC-002**: 100% of self-approval attempts and unauthorized-role approval attempts are refused.
- **SC-003**: 0 blocked or unauthorized actions ever pass `filterPermittedActions` to an LLM.
