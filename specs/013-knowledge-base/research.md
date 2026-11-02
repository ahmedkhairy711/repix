# Research: Business Knowledge Base

## Storage shape

- **Decision**: One `knowledge_entries` table with `type`, `state`, a validated `content` `jsonb` document per type, and an optional `pending_content` `jsonb`. Closures also keep `starts_on`, `ends_on`, and `branch_entry_id` as real columns.
- **Rationale**: All five types share the lifecycle, versioning, authorship, limits, and search (FR-003 to FR-009, FR-018). Content is always read and written whole, as with working hours in `004`. Closures are the only type queried by date and branch (FR-021, US3-3, US3-4), so those fields are columns.
- **Alternatives considered**: A table per type repeats the lifecycle five times and makes the search a five-way union. A generic key-value table loses validation.

## Approved content and pending changes

- **Decision**: `content` is what is in use once the entry is Approved. Editing a Draft rewrites `content`. Editing an Approved entry writes `pending_content` only. Approving a Draft flips `state`; approving with pending changes moves `pending_content` into `content`. Discarding clears `pending_content`. Restoring an Archived entry makes it a Draft whose `content` is the pending changes if any, otherwise the last content.
- **Rationale**: The approved text never disappears while being edited (FR-005). Search reads only `content` of Approved rows, so pending text cannot leak (FR-022).
- **Alternatives considered**: A separate revisions table holds full history, which the spec leaves out of scope.

## Optimistic concurrency

- **Decision**: One `version` column, incremented by every change (edit, approve, discard, archive, restore), written with a compare-and-set `updateMany` as in `012-leads`.
- **Rationale**: Covers both edge cases: a stale edit, and approving an entry that was just archived (FR-007).

## Matching (preview and later F11)

- **Decision**: PostgreSQL full-text search with the `simple` configuration over a `search_text` column, which the API fills from approved `content` with a shared normaliser. The query computes `to_tsvector('simple', search_text)` on the fly over the workspace's Approved rows (at most 1,000, found through the `(tenant_id, state, type)` index); there is no stored tsvector column or GIN index. The question goes through the same normaliser and becomes an OR of prefix terms (`term:*`), minus a short Arabic and English stop-word list. Results are ranked by `ts_rank_cd` and limited to 5.
- **Why no search index**: Prisma does not model generated columns or expression indexes, so later migrations would try to drop them. Scanning at most 1,000 short rows per query stays far below SC-004's one second; add an index with an ADR-free follow-up only if measurements show a need.
- **Normaliser**: lowercase; remove Arabic diacritics (U+064B–U+0652, U+0670) and tatweel (U+0640); map أ إ آ ٱ to ا, ة to ه, ى to ي, ؤ to و, ئ to ي; turn Arabic-Indic digits into Latin digits; split on non-letters and non-digits; for Arabic words longer than three letters, strip one leading `وال`, `بال`, `كال`, `فال`, `لل`, or `ال`. Stored text and question terms also carry, for Arabic words of five letters or more, the form without one glued particle (`و ف ب ل ك`), so "باديكير" finds "وباديكير" and "اشمون" finds "لأشمون". On the SC-003 set this took the hit rate from 18/20 to 20/20.
- **Rationale**: The plan's AI strategy (§9.1) asks for keyword or full-text search in PostgreSQL first, with no embeddings until a test set proves it falls short. The normaliser covers FR-020 and the spelling examples in US4-3 in testable, deterministic code. Normalising in the API, not the database, keeps one implementation for the preview and the F11 retriever, and avoids depending on a database extension or stemmer.
- **Alternatives considered**: `pg_trgm` similarity is tolerant of typos but ranks short Arabic words poorly and needs an extension. PostgreSQL's Arabic snowball stemmer would make results depend on the server build. Embeddings would need an ADR (constitution VII).
- **Matched words**: the API returns the normalised question terms that occur in each result's `search_text`; the web highlights words whose normalised form starts with one of them.

## Closures and "today"

- **Decision**: `starts_on` and `ends_on` are `date` columns. "Today" is computed in the workspace timezone (`tenants.timezone`). A closure is Upcoming, Active, or Past by comparing against that date. The preview's always-included closures are Approved closures with `ends_on >= today` and `starts_on <= today + 30`, whose branch, if any, is not archived.
- **Rationale**: Dates without times avoid timezone drift (US3-2). Status is computed, not stored, so it never goes stale.

## Business profile in the preview

- **Decision**: The preview endpoint returns matches and always-included closures. The web shows the business profile card from the existing `GET business-profile` endpoint, which Agents can already read.
- **Rationale**: Keeps `knowledge` independent of `businesses`, so `businesses` can depend on `knowledge` for the onboarding step without a module cycle (constitution VII). F11 will assemble both in its own module.

## Onboarding step

- **Decision**: `KnowledgeService.hasApprovedEntry(tenantId)` is exported; `BusinessesService.getOnboardingStatus` uses it for the Knowledge step (FR-024).

## Working hours validation for branches

- **Decision**: Move `working-hours.policy.ts` (pure, with its spec) from `modules/businesses/` to `common/policies/` and import it from both modules.
- **Rationale**: Branch hours must validate exactly like profile hours (FR-014). A pure shared policy in `common` avoids one module reaching into another's internals.

## Prices

- **Decision**: Amounts travel and are stored as integer piastres (`amountMinor`), 0 to 1,000,000,000 (10,000,000 EGP). Price kinds are `fixed`, `from`, `range` (`minMinor` ≤ `maxMinor`, else error), and `on_request` with no amount. The currency is implied EGP and not stored.
- **Rationale**: Integers avoid floating-point rounding. The web converts to and from pounds with two decimals.

## Roles and visibility

- **Decision**: Owner and Admin can do everything. Agents get Approved entries only, with `pendingContent` removed from the response; any write returns 403 from the role guard. Archived entries are listed only for Owner and Admin.
- **Rationale**: FR-010.

## Limits

- **Decision**: Count non-archived entries in the create and restore transaction and refuse at 1,000 (and 20 Branches) with `KNOWLEDGE_LIMIT_REACHED`.
- **Rationale**: FR-018. Counting inside the transaction is enough at this size; a rare race past the cap by one is acceptable.

## Audit

- **Decision**: New audit actions `knowledge_entry.approved`, `knowledge_entry.archived`, `knowledge_entry.restored`, recorded in the same transaction with `targetType: 'knowledge_entry'` and metadata `{ type }` only, never entry text.
- **Rationale**: FR-009 and SC-005, without copying business text into the audit log.

## Plain text safety

- **Decision**: The web renders entry text as React text nodes only (no HTML). The API stores it unchanged apart from trimming.
- **Rationale**: FR-016. Treating entry text as data, not instructions, is enforced again in F11's prompt.
