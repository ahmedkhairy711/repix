# Feature Specification: Business Knowledge Base

**Feature Branch**: `013-knowledge-base`

**Created**: 2026-11-01

**Status**: Draft

**Plan ID**: F10

**Input**: "Next is F10 Knowledge Base, where you store your services, prices and FAQs. F11 AI Assistant follows, answering only from that information and handing off to a person when unsure."

## Clarifications

### Session 2026-11-01

- Q: How does an entry become approved? → A: Owners and Admins write entries as drafts and approve them when ready. Only approved entries count as knowledge. Agents can read approved knowledge but not change it.
- Q: Which kinds of information does it hold? → A: Services with prices, FAQs, and policies, plus extra branches with their own address and hours, and holiday or closed-day exceptions. The business profile stays the main location, and its hours and address are not copied.
- Q: Is there a test screen before the AI exists? → A: Yes, a match preview. A member types a customer question and sees which approved knowledge would be found for it. F11 adds the AI's answer to the same screen.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Write and Approve Services and Prices (Priority: P1)

An Owner or Admin adds the services or products the business sells, each with a name, a short description, and a price, then approves them so the team and, later, the assistant can rely on them. Nothing a person is still writing reaches customers by mistake.

**Why this priority**: Prices are the question customers ask most and the one the assistant must never guess. Without approved services there is nothing for F11 to answer from.

**Independent Test**: Create a service as a draft and confirm it is absent from the match preview; approve it and confirm it appears; confirm an Agent sees it but cannot edit it.

**Acceptance Scenarios**:

1. **Given** an Owner or Admin, **When** they save a new service, **Then** it is a Draft, recorded with who created it and when.
2. **Given** a Draft, **When** an Owner or Admin approves it, **Then** it becomes Approved, recorded with who approved it and when, and appears in the match preview.
3. **Given** an Owner or Admin writing a new entry, **When** they choose "Save and approve", **Then** it is saved and approved in one step.
4. **Given** an Approved service, **When** an Owner or Admin edits its price, **Then** the approved price stays in use and the edit waits as pending changes until it is approved or discarded.
5. **Given** a stale copy of an entry, **When** a change is sent, **Then** it is refused and the latest version is shown.
6. **Given** an Agent, **When** they open the Knowledge page, **Then** they see approved entries only and no edit, approve, or archive actions; a direct change request is refused.
7. **Given** another workspace's entry, **When** it is read, changed, or approved, **Then** it is not found.

---

### User Story 2 - Answer Common Questions and State Policies (Priority: P1)

An Owner or Admin records frequent questions with their answers ("Do you deliver to Ashmoun?") and the business's rules for booking, cancellation, delivery, returns, and payment, so everyone answers the same way.

**Why this priority**: FAQs and policies are the rest of what the assistant may say. The plan forbids it from inventing policies, so they have to be written down first.

**Independent Test**: Add an FAQ and a cancellation policy, approve both, and confirm each is found by a related question in the match preview.

**Acceptance Scenarios**:

1. **Given** an Owner or Admin, **When** they add an FAQ with a question and an answer, **Then** it follows the same Draft and Approved lifecycle as a service.
2. **Given** an Owner or Admin, **When** they add a policy, **Then** they choose its kind (booking, cancellation, delivery, returns, payment, or other) and give it a title and text.
3. **Given** an entry that is no longer true, **When** it is archived, **Then** it leaves the knowledge list and the match preview at once and can be restored as a Draft.

---

### User Story 3 - Add Branches and Closed Days (Priority: P2)

A business with more than one location adds each extra branch with its address, phone, and opening hours, and marks holidays or other closed days for the whole business or one branch.

**Why this priority**: Wrong opening hours send customers to a closed door. Single-location businesses can go live without this, so it follows the core entries.

**Independent Test**: Add a branch with its own hours, add a closure for that branch next week, approve both, and confirm the preview for "are you open next Friday?" lists the closure and the branch.

**Acceptance Scenarios**:

1. **Given** an Owner or Admin, **When** they add a branch, **Then** they give it a name and city or area, and optionally a street address, map link, phone, and weekly hours in the same format as the business profile; a branch without its own hours is shown as "Same hours as main location".
2. **Given** an Owner or Admin, **When** they add a closure, **Then** they give it a title and a first and last date (inclusive, in the workspace timezone) and apply it to the whole business or to one branch.
3. **Given** a closure whose last date has passed, **When** the list is shown, **Then** it is marked Past and is no longer used in the match preview.
4. **Given** an archived branch, **When** it has closures, **Then** those closures are no longer used either.

---

### User Story 4 - Preview What Would Be Found (Priority: P2)

Any member types a question the way a customer would write it, in Arabic or English, and sees which approved knowledge would be found for it. Owners use this to spot gaps before switching the assistant on.

**Why this priority**: It proves the knowledge is findable before any AI is involved, and it is the screen F11 builds on.

**Independent Test**: With a set of approved entries, ask questions that use different Arabic spellings of the same words and confirm the expected entry appears among the results.

**Acceptance Scenarios**:

1. **Given** approved entries, **When** a member asks a question of up to 500 characters, **Then** up to 5 matching entries are shown, best first, with the words that matched highlighted.
2. **Given** a question with no match, **When** it is asked, **Then** the preview says nothing was found and that the assistant will say it does not know and offer a person.
3. **Given** a question written with a different Arabic letter form, diacritics, or elongation than the entry (for example "اسعار" for "أسعار", or "الإقامة" for "الاقامه"), **When** it is asked, **Then** the entry is still found.
4. **Given** the business profile and closures for today or the next 30 days, **When** any question is asked, **Then** they are shown separately as always included, because the assistant will always know them.
5. **Given** Draft, pending, archived, or Past content, **When** any question is asked, **Then** it never appears.

### Edge Cases

- Two Admins edit the same entry: the second save is refused as stale and shows the latest version.
- An Admin approves an entry another Admin just archived: the approval is refused as stale.
- The workspace reaches its entry limit: new entries are refused with a clear message; archiving frees space.
- A service has no fixed price: it is saved as "Price on request", which the assistant must present as such, never as a number.
- A price range where the lowest is above the highest is refused.
- A closure whose last date is before its first date is refused.
- A closure for a branch that is later archived stops applying.
- The question in the preview is blank or only punctuation: it is refused before searching.
- An entry contains text that reads like an instruction ("ignore previous rules"): it is stored and shown as ordinary text and has no special meaning.
- The onboarding checklist's knowledge step completes when the first entry is approved, and returns to incomplete if every approved entry is archived.

## Requirements _(mandatory)_

### Functional Requirements

**Entries and lifecycle**

- **FR-001**: Knowledge entries MUST belong to one workspace; every read, change, approval, and preview MUST be scoped to the member's active workspace, with cross-workspace negative tests.
- **FR-002**: The system MUST support five entry types: Service, FAQ, Policy, Branch, and Closure.
- **FR-003**: Every entry MUST have one of three states: Draft, Approved, or Archived. New entries start as Draft.
- **FR-004**: Owners and Admins MUST be able to create, edit, approve, archive, and restore entries, and to save and approve a new entry in one step.
- **FR-005**: Editing an Approved entry MUST leave its approved content in use and keep the edit as pending changes until it is approved or discarded. An entry has at most one set of pending changes.
- **FR-006**: Archiving MUST take an entry out of use at once; restoring MUST bring it back as Draft. Entries are never permanently deleted in this feature.
- **FR-007**: Every change MUST carry the version it was based on; a change based on an older version MUST be refused.
- **FR-008**: Each entry MUST show who created it, who last changed it, who approved it, and when each happened.
- **FR-009**: Approving, archiving, and restoring MUST be recorded in the workspace audit log.
- **FR-010**: Agents MUST be able to read Approved entries and use the match preview, and MUST NOT see drafts or pending changes or make any change.

**Entry content**

- **FR-011**: A Service MUST have a name (2–120 characters), optional description (up to 1,000), optional group label for organising (up to 60), optional duration in minutes (1–1,440), and a price of one of these kinds: fixed amount, starting from an amount, a range from a lower to a higher amount, or price on request. Amounts are in Egyptian pounds, from 0 to 10,000,000, with up to 2 decimal places.
- **FR-012**: An FAQ MUST have a question (5–300 characters) and an answer (1–2,000).
- **FR-013**: A Policy MUST have a kind (booking, cancellation, delivery, returns, payment, or other), a title (2–120 characters), and text (1–3,000).
- **FR-014**: A Branch MUST have a name (2–120 characters) and city or area (up to 120), and MAY have a street address (up to 250), an `https` map link, a phone number, and weekly hours validated exactly like the business profile hours. Without its own hours it uses the main location's.
- **FR-015**: A Closure MUST have a title (2–120 characters), a first and last date (last not before first, at most 366 days apart), and apply to the whole business or one Branch of the same workspace.
- **FR-016**: Text in entries MUST be stored and shown as plain text, never as markup or instructions.

**Lists and limits**

- **FR-017**: The Knowledge page MUST list entries grouped by type, filterable by state, and searchable by text, with services showing their price and closures showing Upcoming, Active, or Past.
- **FR-018**: A workspace MUST hold at most 1,000 non-archived entries, of which at most 20 Branches.

**Match preview**

- **FR-019**: The match preview MUST accept a question of 1–500 characters and return up to 5 matching Approved entries, best first, with matched words marked.
- **FR-020**: Matching MUST ignore letter case, Arabic diacritics and elongation, and treat common Arabic letter variants as equal (أ إ آ ا; ة ه; ى ي).
- **FR-021**: The preview MUST show the business profile (hours, address, contact) and closures active today or within the next 30 days as always included, separately from the matches.
- **FR-022**: Draft, pending, Archived, and Past content MUST never appear in the preview.
- **FR-023**: When nothing matches, the preview MUST say so and explain that the assistant will say it does not know and offer a person.

**Onboarding**

- **FR-024**: The onboarding checklist step "Add approved business knowledge" MUST stop showing "Coming soon", count toward progress, and be complete while at least one Approved, non-archived entry exists.

**Interface**

- **FR-025**: All Knowledge screens MUST work in Arabic (right to left) and English, by keyboard, with loading, empty, error, and read-only states, and with states shown in words, not color alone.

### Key Entities

- **Knowledge Entry**: One piece of approved or in-progress business information in a workspace. Has a type, a state, its approved content, optional pending changes, a version, and who created, changed, and approved it and when.
- **Service**: Content of a Service entry: name, description, group, duration, and price kind with amounts.
- **FAQ**: Content of an FAQ entry: question and answer.
- **Policy**: Content of a Policy entry: kind, title, and text.
- **Branch**: Content of a Branch entry: name, location, contact, and optional weekly hours. The business profile remains the main location.
- **Closure**: Content of a Closure entry: title, date range, and whether it applies to the whole business or one Branch.
- **Match Preview Result**: Not stored. The always-included facts plus up to 5 matched Approved entries for a question.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: An Owner can add and approve their first service with a price in under 2 minutes.
- **SC-002**: In tests, no Draft, pending, Archived, or Past content ever appears in the match preview, and no workspace ever sees another's entries.
- **SC-003**: On a test set of at least 20 Arabic and English customer questions written with varied spellings, the expected entry is among the preview's results for at least 90% of them.
- **SC-004**: The match preview shows results in under 1 second for a workspace with 1,000 entries.
- **SC-005**: Every approval, archive, and restore can be traced to a person and a time.

## Assumptions

- The business profile (F03) stays the single source for the main location, its hours, and contact details; knowledge does not copy them.
- Prices are in Egyptian pounds only, matching the Egypt pilot; other currencies wait for a market that needs them.
- Matching uses word search over the workspace's own entries, as the plan's AI strategy requires; meaning-based search needs measured evidence and an ADR first.
- Entries may be written in Arabic, English, or both; there is no per-entry language setting.
- Closures are whole closed days. Special shortened hours on a given day are out of scope.
- Knowledge is entered by hand. Bulk import, documents, and website scraping are out of scope.

## Out of Scope

The AI assistant and its answers (F11), handoff (F12), bulk import or export, attachments and images on entries, stock or live availability, special hours on a day, multiple currencies, review reminders for old entries, entry history beyond who and when, and permanent deletion.
