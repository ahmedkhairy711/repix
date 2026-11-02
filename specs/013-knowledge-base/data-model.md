# Data Model: Business Knowledge Base

## Enums

- `KnowledgeEntryType`: `service`, `faq`, `policy`, `branch`, `closure`
- `KnowledgeEntryState`: `draft`, `approved`, `archived`
- `PolicyKind` (in content, contracts only): `booking`, `cancellation`, `delivery`, `returns`, `payment`, `other`
- `PriceKind` (in content, contracts only): `fixed`, `from`, `range`, `on_request`

## `knowledge_entries`

| Column                    | Type                       | Notes                                                                                           |
| :------------------------ | :------------------------- | :---------------------------------------------------------------------------------------------- |
| `id`                      | uuid PK                    |                                                                                                 |
| `tenant_id`               | uuid FK → tenants, cascade | Every query filters by it                                                                       |
| `type`                    | `KnowledgeEntryType`       | Fixed at creation                                                                               |
| `state`                   | `KnowledgeEntryState`      | Default `draft`                                                                                 |
| `content`                 | jsonb                      | Typed by `type` (below). In use when `state = approved`                                         |
| `pending_content`         | jsonb, null                | Only while `state = approved`                                                                   |
| `search_text`             | text                       | Normalised from `content`; empty unless `state = approved`                                      |
| `starts_on` / `ends_on`   | date, null                 | Closures only; `ends_on >= starts_on`, at most 366 days apart                                   |
| `branch_entry_id`         | uuid FK → self, null       | Closures only; a Branch of the same tenant. No action on delete, so workspace deletion cascades |
| `version`                 | int, default 1             | Compare-and-set on every change                                                                 |
| `created_by_user_id`      | uuid FK → users, set null  |                                                                                                 |
| `updated_by_user_id`      | uuid FK → users, set null  | Last edit, approve, discard, archive, or restore                                                |
| `approved_by_user_id`     | uuid FK → users, set null  | Last approval                                                                                   |
| `approved_at`             | timestamptz, null          |                                                                                                 |
| `pending_by_user_id`      | uuid FK → users, set null  | Who wrote the pending changes                                                                   |
| `pending_at`              | timestamptz, null          |                                                                                                 |
| `archived_at`             | timestamptz, null          |                                                                                                 |
| `created_at`/`updated_at` | timestamptz                |                                                                                                 |

**Indexes**: `(tenant_id, state, type)`; `(tenant_id, type, ends_on)` for closures. No search index; see research.md.

**Checks** (in the migration): `pending_content IS NULL OR state = 'approved'`; closure columns null unless `type = 'closure'`; `ends_on >= starts_on`.

## Content documents

| Type      | Fields                                                                                                                                                                                       |
| :-------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `service` | `name` 2–120; `description` ≤1000 or null; `group` ≤60 or null; `durationMinutes` 1–1440 or null; `price` (below)                                                                            |
| `faq`     | `question` 5–300; `answer` 1–2000                                                                                                                                                            |
| `policy`  | `kind` `PolicyKind`; `title` 2–120; `body` 1–3000                                                                                                                                            |
| `branch`  | `name` 2–120; `area` 1–120; `streetAddress` ≤250 or null; `mapLink` `https` or null; `phone` or null (same rules as profile); `workingHours` `WeeklyHours` or null (null means same as main) |
| `closure` | `title` 2–120; `startsOn`, `endsOn` `YYYY-MM-DD`; `branchId` uuid or null (whole business)                                                                                                   |

`price`: `{ kind: 'fixed' | 'from', amountMinor }`, `{ kind: 'range', minMinor, maxMinor }` with `minMinor <= maxMinor`, or `{ kind: 'on_request' }`. Amounts are integers 0 to 1,000,000,000 piastres.

Text fields are trimmed; blank optional text becomes null.

## Search text per type

- `service`: name, group, description, and the price in pounds
- `faq`: question and answer
- `policy`: kind label in Arabic and English, title, body
- `branch`: name, area, street address
- `closure`: title, and the branch name when set

## State transitions

```text
            create (approve=false)            create (approve=true)
                 │                                   │
                 ▼                                   ▼
   ┌──────── Draft ───────── approve ──────────▶ Approved ◀──┐
   │          │ edit (rewrites content)            │  │       │ approve (pending → content)
   │          │                                    │  └─ edit (writes pending) ─┘
   │       archive                              archive     discard (clears pending)
   │          ▼                                    ▼
   └──────▶ Archived ◀─────────────────────────────┘
               │ restore → Draft (content = pending ?? content)
```

Every transition increments `version` and sets `updated_by_user_id`. Approve, archive, and restore write an audit entry. `search_text` is recomputed whenever the row becomes or stays Approved with new `content`, and emptied otherwise.

## Derived values (not stored)

- **Closure status**: `upcoming` if `starts_on > today`, `active` if `starts_on <= today <= ends_on`, `past` if `ends_on < today`, with today in the workspace timezone.
- **Onboarding Knowledge step**: done when an entry with `state = approved` exists.
