# HTTP API: Business Knowledge Base

All routes sit under `/api/workspaces/:workspaceId`, require a session, workspace membership, and the role shown. Writes need the CSRF header. Shapes live in `packages/contracts/src/knowledge.ts`.

| Method | Path                                  | Roles               | Purpose                          |
| :----- | :------------------------------------ | :------------------ | :------------------------------- |
| GET    | `/knowledge`                          | Owner, Admin, Agent | List entries                     |
| GET    | `/knowledge/:entryId`                 | Owner, Admin, Agent | Read one entry                   |
| POST   | `/knowledge`                          | Owner, Admin        | Create (optionally approve)      |
| PATCH  | `/knowledge/:entryId`                 | Owner, Admin        | Edit content                     |
| POST   | `/knowledge/:entryId/approve`         | Owner, Admin        | Approve draft or pending changes |
| POST   | `/knowledge/:entryId/discard-changes` | Owner, Admin        | Drop pending changes             |
| POST   | `/knowledge/:entryId/archive`         | Owner, Admin        | Take out of use                  |
| POST   | `/knowledge/:entryId/restore`         | Owner, Admin        | Bring back as Draft              |
| POST   | `/knowledge/preview`                  | Owner, Admin, Agent | Match a question                 |

## Entry

```ts
interface KnowledgeEntryDto {
  id: string;
  type: KnowledgeEntryType;
  state: KnowledgeEntryState;
  version: number;
  content: KnowledgeContent; // discriminated by `type`
  pendingContent: KnowledgeContent | null; // always null for Agents
  closureStatus: 'upcoming' | 'active' | 'past' | null; // closures only
  createdByName: string | null;
  updatedByName: string | null;
  approvedByName: string | null;
  pendingByName: string | null;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  pendingAt: string | null;
}
```

## List

`GET /knowledge?type=&state=&q=`

- `type` optional, one of the entry types.
- `state` optional. Owner and Admin default to Draft plus Approved; `archived` returns the 100 most recently archived. Agents always get Approved only, whatever they send.
- `q` optional, up to 100 characters, a case- and spelling-insensitive contains filter over the entry's text using the same normaliser.
- Response `{ items: KnowledgeEntryDto[], counts: { active: number, limit: 1000, branches: number, branchLimit: 20 } }`, ordered by type, then name or title.

## Create

`POST /knowledge` body `{ type, content, approve?: boolean }` → `201 KnowledgeEntryDto`.

## Edit

`PATCH /knowledge/:entryId` body `{ content, expectedVersion }` → `200 KnowledgeEntryDto`. On a Draft it replaces `content`; on an Approved entry it replaces `pendingContent`. Archived entries return `409 KNOWLEDGE_ENTRY_ARCHIVED`.

## Lifecycle actions

`approve`, `discard-changes`, `archive`, `restore` take `{ expectedVersion }` and return `200 KnowledgeEntryDto`.

- `approve` on an Approved entry without pending changes, or on an Archived entry: `409 KNOWLEDGE_INVALID_TRANSITION`.
- `discard-changes` without pending changes: `409 KNOWLEDGE_INVALID_TRANSITION`.
- `restore` on a non-archived entry: `409 KNOWLEDGE_INVALID_TRANSITION`; past the limit: `409 KNOWLEDGE_LIMIT_REACHED`.

## Preview

`POST /knowledge/preview` body `{ question }` (1–500 characters, must contain a letter or digit) →

```ts
interface KnowledgePreviewDto {
  terms: string[]; // normalised question terms used
  matches: { entry: KnowledgeEntryDto; matchedTerms: string[] }[]; // up to 5, best first
  closures: KnowledgeEntryDto[]; // always included: active or within 30 days
}
```

## Errors

| Status | Code                           | When                                                |
| :----- | :----------------------------- | :-------------------------------------------------- |
| 400    | `VALIDATION_ERROR`             | Bad content; `details` carries field codes          |
| 403    | `INSUFFICIENT_ROLE`            | Agent attempts a write (existing guard)             |
| 404    | `KNOWLEDGE_ENTRY_NOT_FOUND`    | Missing, other workspace, or non-approved for Agent |
| 409    | `KNOWLEDGE_VERSION_CONFLICT`   | `expectedVersion` is stale                          |
| 409    | `KNOWLEDGE_INVALID_TRANSITION` | Action not allowed in the current state             |
| 409    | `KNOWLEDGE_ENTRY_ARCHIVED`     | Edit on an archived entry                           |
| 409    | `KNOWLEDGE_LIMIT_REACHED`      | 1,000 entries or 20 branches                        |
| 422    | `KNOWLEDGE_BRANCH_INVALID`     | Closure branch missing, archived, or not a Branch   |

## Onboarding

`GET /onboarding-status` (existing): the `knowledge` step reports `done` or `todo` instead of `coming_soon`.
