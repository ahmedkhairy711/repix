# Implementation Plan & Tasks: Policy Engine & Approvals (`016-policy-and-approvals`)

## Modules & Files

- `packages/contracts/src/policy.ts` + `auth.ts` + `index.ts`
- `apps/api/prisma/schema.prisma` + `migrations/20261120160000_add_policy_and_approvals/migration.sql`
- `apps/api/src/modules/policy-engine/`:
  - `canonical-hash.ts` (+ `.spec.ts`)
  - `policy-evaluator.ts` (+ `.spec.ts`)
  - `policy-rules.service.ts`
  - `approvals.service.ts` (+ `.spec.ts`)
  - `policy-approvals.controller.ts`
  - `dto/policy-approvals.dto.ts`
  - `policy-engine.module.ts`

## Tasks

- [x] T001 Add `packages/contracts/src/policy.ts`, error codes in `auth.ts`, and Prisma models/migration (`ActionPolicyRule`, `ApprovalRequest`) + audit actions
- [x] T002 [P] Implement `canonical-hash.ts` (+ `.spec.ts`) and `policy-evaluator.ts` (+ `.spec.ts`)
- [x] T003 Implement `policy-rules.service.ts`, `approvals.service.ts` (+ `.spec.ts`), `dto/policy-approvals.dto.ts`, `policy-approvals.controller.ts`, and `policy-engine.module.ts`; register in `app.module.ts`
- [x] T004 Verify `pnpm format:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build`
