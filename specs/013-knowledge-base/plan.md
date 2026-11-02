# Implementation Plan: Business Knowledge Base

**Branch**: `013-knowledge-base` | **Date**: 2026-11-01 | **Spec**: [spec.md](./spec.md)

## Summary

Add a `knowledge` module with one `knowledge_entries` table holding Services, FAQs, Policies, Branches, and Closures, each with typed content, a Draft → Approved → Archived lifecycle, pending changes on approved entries, version checks, and audit entries for approvals. A shared Arabic-aware normaliser feeds PostgreSQL full-text search for a match preview that F11 will reuse as its retriever. The web gets a Knowledge page with per-type editors and a "Test a question" panel, and the onboarding Knowledge step goes live. See [research.md](./research.md), [data-model.md](./data-model.md), and [contracts/http-api.md](./contracts/http-api.md).

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node 22

**Primary Dependencies**: NestJS, Prisma, class-validator (API); React 19, Vite 8, Tailwind v4, existing `components/ui` (web). No new dependencies.

**Storage**: PostgreSQL 17: new `knowledge_entries` table with check constraints and two enums; search runs on the fly over at most 1,000 rows per workspace.

**Testing**: Vitest unit tests (normaliser, content policy, closure status), Supertest e2e (`apps/api/test/knowledge.e2e-spec.ts`), Vitest + Testing Library for web.

**Target Platform**: Existing API and SPA.

**Project Type**: Web application (monorepo: `apps/api`, `apps/web`, `packages/contracts`).

**Performance Goals**: Preview under 1 second at 1,000 entries per workspace (SC-004); the tenant and state index keeps the scan to at most 1,000 short rows.

**Constraints**: Tenant-scoped everything; no entry text in logs or audit metadata; Arabic and English, RTL.

**Scale/Scope**: Up to 1,000 non-archived entries and 20 branches per workspace.

## Constitution Check

- **I. Tenant Isolation**: **PASS**. Every query filters by `tenant_id` from the membership guard; closure branches must belong to the same tenant; e2e tests cover cross-workspace read, edit, approve, preview, and branch reference.
- **II. Security & Privacy**: **PASS**. Entry text is stored as plain text and rendered as text; the preview question is in a POST body, not a URL, and is not logged; audit metadata holds the type only.
- **III. Provider Abstraction**: **N/A**. No channel work.
- **IV. Async Processing**: **N/A**. No webhooks or queues.
- **V. Grounded AI**: **PASS**. Only Approved `content` is searchable; drafts, pending changes, archived entries, and past closures are excluded by query and tested (FR-022). "Price on request" is a distinct kind so F11 never sees a number that isn't there.
- **VI. Human Control**: **N/A** for this feature.
- **VII. Modular Monolith**: **PASS**. `knowledge` owns its table; `businesses` uses `KnowledgeService.hasApprovedEntry`; `knowledge` does not depend on `businesses`. The working-hours policy moves to `common/policies/` as a shared pure function. No vector DB.
- **VIII. Tests**: **PASS**. Validation, authorization, happy and failure paths, tenant negatives, and the grounded-retrieval guarantees are in the task list.
- **IX. Accessibility & RTL**: **PASS**. Logical layout, keyboard-operable editor drawer and preview, states in words, tokens only.
- **X. Observability**: **PASS**. Standard request logging; no usage events, since no AI runs yet.

Post-design re-check: no violations; no complexity tracking needed.

## Project Structure

### Documentation (this feature)

```text
specs/013-knowledge-base/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/http-api.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code

```text
packages/contracts/src/knowledge.ts                 # enums, content shapes, DTOs, limits
packages/contracts/src/auth.ts                      # new error codes

apps/api/prisma/schema.prisma                       # enums + KnowledgeEntry model
apps/api/prisma/migrations/<ts>_add_knowledge_entries/ # table, enums, checks, indexes
apps/api/src/common/policies/working-hours.policy.ts (moved from modules/businesses)
apps/api/src/modules/knowledge/
├── knowledge.module.ts
├── knowledge.controller.ts
├── knowledge.service.ts                            # lifecycle, list, limits, audit
├── knowledge-search.service.ts                     # preview query (F11 reuses it)
├── knowledge-content.policy.ts (+ .spec.ts)        # per-type validation, search text
├── text-normalizer.ts (+ .spec.ts)                 # Arabic/English normaliser
├── closure-status.ts (+ .spec.ts)
└── dto/knowledge.dto.ts
apps/api/src/modules/audit/audit.service.ts         # three new actions
apps/api/src/modules/businesses/businesses.service.ts  # onboarding step
apps/api/test/knowledge.e2e-spec.ts

apps/web/src/features/knowledge/
├── knowledge-api.ts
├── knowledge-page.tsx (+ .test.tsx)                # tabs by type, filters, list, empty states
├── entry-editor-drawer.tsx (+ .test.tsx)           # per-type forms, save / save and approve
├── service-fields.tsx, faq-fields.tsx, policy-fields.tsx, branch-fields.tsx, closure-fields.tsx
├── price.ts (+ .test.ts)                           # pounds ↔ piastres, formatting
├── question-preview.tsx (+ .test.tsx)              # "Test a question" panel with highlights
└── highlight.ts (+ .test.ts)
apps/web/src/app/router.tsx                         # /app/knowledge
apps/web/src/features/workspace/workspace-shell-page.tsx  # nav item, onboarding link
apps/web/src/lib/i18n/messages.ts                   # Arabic and English copy
```

**Structure Decision**: Same three-package layout as `012-leads`. The branch hours editor reuses `WorkingHoursCard` from `features/business`, moved to a shared spot only if its props need changing (reuse-on-second-use rule).

## Complexity Tracking

None.
