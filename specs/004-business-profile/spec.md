# Feature Specification: Business Profile, Working Hours & Onboarding Checklist

**Feature Branch**: `004-business-profile`

**Created**: 2026-11-01

**Status**: Approved

## Clarifications

### Session 2026-11-01

- Q: Should weekly working hours be part of F03 or deferred to F10? → A: F03 includes weekly hours (split shifts, overnight ranges) for the single primary location; branches, holidays, and policies go to F10.
- Q: Non-blocking onboarding checklist or mandatory wizard? → A: Non-blocking, self-updating checklist card on the workspace overview.

**Input**: User description: "Implement Feature F03: Business Profile & Onboarding — let each workspace describe its business (identity, category, contact details, primary location, working hours) and guide new workspaces through a bilingual onboarding checklist, with Owner/Admin editing, Agent read-only access, strict tenant isolation, and the Repix vector-only brand system."

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Describe the Business Once, Accurately (Priority: P1)

A clinic, salon, shop, or restaurant Owner (or Admin) opens **Business Profile** (`/app/settings/business`) in Arabic (RTL) or English (LTR) and fills in who the business is: display name, business category, a short description, default language and timezone, public contact details (phone, WhatsApp number shown to customers, email, website), and the primary location (governorate/city, street address, optional map link). The profile shows when it was last updated and by whom, so the team knows the facts are current. Agents can open the same screen read-only, because they need the same facts when answering customers.

**Why this priority**: Every later capability — the Unified Inbox context panel, grounded AI answers, lead capture, and handoff messaging — depends on trustworthy, structured business facts. Without a profile, Repix cannot answer even "where are you?" or "what's your number?" correctly.

**Independent Test**: Sign in as an Owner, complete and save the profile, reload and confirm all values persist; sign in as an Agent of the same workspace and confirm the profile is visible but not editable; sign in as an Owner of a different workspace and confirm the first workspace's profile is inaccessible.

**Acceptance Scenarios**:

1. **Given** an Owner or Admin of an active workspace, **When** they enter a valid display name, category, description, contact details, and primary location and save, **Then** the profile is stored for that workspace only, a success confirmation is shown, and "Last updated" reflects the current time and their name.
2. **Given** an Agent of the workspace, **When** they open Business Profile, **Then** they see every saved value with a calm read-only notice and no editable fields or save action.
3. **Given** an Owner or Admin enters invalid data (e.g., a malformed phone number, a website without `http(s)://`, a description over the length limit), **When** they try to save, **Then** nothing is saved and each invalid field shows a specific, localized message.
4. **Given** two Admins edit the same profile at the same time, **When** the second one saves after the first, **Then** the second save is rejected with a clear "this profile changed since you opened it — review the latest version" message instead of silently overwriting the first edit.
5. **Given** a member of Workspace B, **When** they attempt to read or change Workspace A's profile by any means, **Then** access is denied and no data from Workspace A is revealed.

---

### User Story 2 - Publish Accurate Working Hours (Priority: P1)

The Owner or Admin sets the weekly working hours of the primary location: for each weekday, the business is either closed or open during up to two time ranges (split shifts are common, e.g., a clinic open 10:00–14:00 and 18:00–22:00), and a range may extend past midnight (e.g., a café open 16:00–02:00). Hours are always interpreted in the workspace timezone. The profile and the workspace overview show a live "Open now / Closed now — opens at …" status computed from these hours.

_Clarified 2026-11-01: weekly hours for the single primary location are in scope for F03; multiple branches, holidays/exceptions, and policies are deferred to F10._

**Why this priority**: "Are you open now?" and "What time do you close?" are among the most frequent inbound customer questions; wrong hours directly damage trust and are exactly the kind of fact AI must never guess.

**Independent Test**: Configure Sunday–Thursday 10:00–14:00 and 18:00–22:00, Friday closed, Saturday 16:00–02:00; verify the "open now" status at representative times (inside a range, between split shifts, after midnight on Saturday night, on Friday) matches expectations in the workspace timezone.

**Acceptance Scenarios**:

1. **Given** an Owner or Admin, **When** they mark a weekday as closed or add one or two open ranges and save, **Then** the weekly schedule is stored and displayed back exactly, with weekdays ordered starting from Saturday for Arabic and from Sunday or Monday per locale convention for English.
2. **Given** a day with two ranges that overlap (e.g., 10:00–15:00 and 14:00–18:00), **When** they save, **Then** the save is rejected with a message identifying the overlapping ranges.
3. **Given** Saturday is configured 16:00–02:00, **When** the current workspace-local time is Sunday 01:30, **Then** the status shows "Open now" and indicates closing at 02:00.
4. **Given** the workspace timezone is changed, **When** the status is next computed, **Then** the same configured wall-clock hours are applied in the new timezone.

---

### User Story 3 - Guided Onboarding Checklist (Priority: P2)

Right after creating a workspace (and whenever they return), Owners and Admins see an **onboarding checklist** that shows what is needed before Repix can serve customers: complete the business profile, set working hours, invite a teammate, connect a messaging channel, and add approved business knowledge. Each item shows its status, links directly to the right screen, and completes automatically when the underlying data exists. Items that depend on features not yet available are shown as "Coming soon" rather than hidden, so the path to go-live is clear.

_Clarified 2026-11-01: onboarding is a non-blocking, self-updating checklist card on the workspace overview; no mandatory wizard gates the app._

**Why this priority**: Pilot businesses are non-technical and time-poor; a visible, self-updating path to go-live reduces setup abandonment and support load. It ranks after the profile itself because it only guides — it adds no new business data.

**Independent Test**: Create a fresh workspace and verify 0 of the available items are complete; complete the profile, set hours, and invite a teammate, verifying each item turns complete immediately without manual ticking; verify channel and knowledge items show "Coming soon".

**Acceptance Scenarios**:

1. **Given** a newly created workspace, **When** the Owner views the workspace overview, **Then** the checklist shows each step with status (Not started / Done / Coming soon), progress as "X of N available steps done", and a direct action link per available step.
2. **Given** the Owner completes all required profile fields and saves, **When** they return to the overview, **Then** "Complete business profile" shows Done without any manual action.
3. **Given** all available steps are done, **When** the Owner views the overview, **Then** the checklist shows a completed state celebrating readiness for the next milestone (channel connection) instead of disappearing silently.
4. **Given** an Agent, **When** they view the overview, **Then** they do not see setup actions they cannot perform; at most they see a read-only summary of workspace readiness.

---

### Edge Cases

- A workspace created before this feature (no profile yet) opens Business Profile: fields are pre-filled from existing workspace data (name, default language, timezone) and everything else is empty; nothing breaks for existing members.
- Display name edited to a value already used by another workspace: allowed (display names are not unique); the workspace URL identifier is unchanged.
- Workspace timezone changed while hours are configured: hours keep their wall-clock values and are reinterpreted in the new timezone; the user is told this before saving.
- All seven days marked closed: allowed; status shows "Closed" with no "opens at" hint, and the hours checklist step still counts as done because hours were deliberately set.
- A range whose end equals its start (e.g., 09:00–09:00): rejected as invalid; "open 24 hours" is expressed explicitly with a dedicated per-day option.
- Daylight-saving or offset changes in the workspace timezone: status uses the timezone's rules in effect at the moment of evaluation.
- Member's role is downgraded from Admin to Agent while the edit form is open: the next save is rejected for insufficient role and the screen switches to read-only.
- Arabic users entering Arabic-Indic digits (٠١٢٣…) in phone or time fields: accepted and normalized to standard digits.
- Very long Arabic or English text in description/address: limited and counted consistently in both languages; layout does not break in RTL or LTR.

## Requirements _(mandatory)_

### Functional Requirements

**Business Profile**

- **FR-001**: Each workspace MUST have exactly one business profile, owned by and visible only within that workspace.
- **FR-002**: The profile MUST capture: display name (2–120 characters, required), business category (required, from a fixed list: Clinic & Medical, Beauty & Salon, Apparel & Retail, Restaurant & Café, Education & Training, Real Estate, Services, Other — with a short custom label when "Other"), short description (optional, up to 500 characters), default language and timezone (required, reusing the workspace settings), public phone number (optional), public WhatsApp number shown to customers (optional, informational only — not a channel connection), business email (optional), website (optional, `http`/`https` only), governorate/city (optional), street address (optional, up to 250 characters), and map link (optional, `https` only).
- **FR-003**: A profile MUST count as "complete" when display name, category, at least one contact method (phone, WhatsApp number, or email), and governorate/city are present.
- **FR-004**: The system MUST validate all fields on save and return field-specific, localized error messages; no partial saves are allowed.
- **FR-005**: Phone and WhatsApp numbers MUST be stored in an international format; local Egyptian formats (e.g., `010…`) and Arabic-Indic digits MUST be accepted and normalized, defaulting to Egypt (`+20`) when no country code is given.
- **FR-006**: The system MUST record who last updated the profile and when, and display "Last updated by {name} on {date}" to all members.
- **FR-007**: The system MUST prevent lost updates: a save based on an outdated version of the profile MUST be rejected with guidance to review the latest version.
- **FR-008**: Existing workspaces MUST receive a profile automatically pre-filled from current workspace data (display name, default language, timezone) without disrupting active sessions.
- **FR-009**: The workspace URL identifier (slug) MUST NOT be editable from the profile in this feature.

**Working Hours**

- **FR-010**: Owners and Admins MUST be able to set, for each of the seven weekdays, one of: Closed, Open 24 hours, or Open during one or two time ranges in the workspace timezone.
- **FR-011**: A time range MAY end after midnight (overnight); its closing time then applies to the following calendar day.
- **FR-012**: The system MUST reject ranges with equal start and end times and overlapping ranges within the same day (including an overnight range overlapping the next day's first range).
- **FR-013**: The system MUST compute and display a current status — "Open now · closes at HH:MM" or "Closed now · opens {day} at HH:MM" (or "Closed" when no open time exists) — in the workspace timezone, in both Arabic and English, using the member's locale for time formatting.
- **FR-014**: Hours MUST be considered "set" once saved at least once, even if every day is Closed.

**Onboarding Checklist**

- **FR-015**: The system MUST present an onboarding checklist with these steps, in order: (1) Complete business profile, (2) Set working hours, (3) Invite a teammate, (4) Connect a messaging channel, (5) Add approved business knowledge.
- **FR-016**: Step status MUST be derived automatically from workspace data — profile completeness (FR-003), hours set (FR-014), and at least one other active member or pending invitation — with no manual ticking.
- **FR-017**: Steps depending on features not yet delivered (channel connection, knowledge) MUST display "Coming soon", be excluded from the progress denominator, and become active automatically when those features ship.
- **FR-018**: Each available, incomplete step MUST link directly to the screen where it is completed.
- **FR-019**: The checklist MUST be a non-blocking card on the workspace overview; members MUST be able to use every other available screen regardless of checklist progress.

**Access Control, Isolation & Audit**

- **FR-020**: Only Owners and Admins MUST be able to change the profile or working hours; Agents MUST have read-only access; non-members MUST have no access.
- **FR-021**: The active workspace MUST always be resolved from the member's authenticated session, never from a workspace identifier supplied by the client alone; every read and write MUST be scoped to that workspace.
- **FR-022**: Every successful profile or hours change MUST be recorded in the workspace audit log with the actor, timestamp, and the names of the fields changed (not their values); denied change attempts MUST also be audited.
- **FR-023**: Business contact details are business data, not customer data, but MUST still never appear in application logs.

**Experience & Accessibility**

- **FR-024**: All new screens and messages MUST be fully available in Arabic (RTL) and English (LTR) with identical capability.
- **FR-025**: Every screen MUST implement loading, empty, error (with retry), and pending/disabled states, prevent double submission, and be fully keyboard-operable with labelled fields.
- **FR-026**: The brand mark MUST appear only via the vector logo components; no raster logos.

### Key Entities _(include if feature involves data)_

- **Business Profile**: One per workspace. Display name, category (+ custom label for Other), description, public phone, public WhatsApp number, business email, website, governorate/city, street address, map link, version, last updated by, last updated at. Default language and timezone continue to live on the workspace and are edited through the profile screen.
- **Weekly Working Hours**: Belongs to the business profile's primary location. Seven day entries, each Closed, Open 24 hours, or up to two time ranges (open time, close time, overnight implied when close ≤ open). Interpreted in the workspace timezone.
- **Onboarding Checklist Status**: Not stored as manual state; a derived view over profile completeness, hours set, team size/pending invitations, and (later) channel and knowledge availability.
- **Audit Event**: Existing workspace audit log, extended with "business profile updated", "working hours updated", and "profile change denied" events.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: A first-time Owner can complete the business profile and weekly hours in under 4 minutes in either language without assistance.
- **SC-002**: 100% of cross-workspace read and write attempts against another workspace's profile or hours are denied in automated negative tests, with zero data disclosed.
- **SC-003**: 100% of attempted profile or hours changes by Agents are rejected and audited.
- **SC-004**: The "open now" status is correct in 100% of a reference test set covering split shifts, overnight ranges, closed days, 24-hour days, and timezone changes.
- **SC-005**: Checklist steps reflect underlying changes on the next view of the overview with no manual action in 100% of tested flows.
- **SC-006**: 100% of new user-facing text exists in both Arabic and English, and every new screen passes RTL and LTR visual review with no clipped or misaligned content.
- **SC-007**: Concurrent edits never silently overwrite each other: 100% of stale saves in tests are rejected with a recoverable message.

## Assumptions

- Builds on `001-auth-workspace`, `002-google-oauth`, and `003-team-rbac`: workspaces, Google sign-in, sessions, roles (Owner/Admin/Agent), audit logging, and tenant-isolation guards already exist.
- One primary location per workspace in this feature; multiple branches, public holidays/exceptions, and booking/cancellation/delivery policies belong to F10 Business Knowledge Base.
- Logo/image upload is out of scope (file attachments default to "Defer" in the product decisions log); the workspace shows initials or the default mark.
- The fixed category list is a pilot default and can be extended later; choosing the first target vertical remains an open product decision and is not assumed here.
- The public WhatsApp number is display information for customers and teammates; connecting WhatsApp Business Cloud API is F05.
- Profile facts become sources for grounded AI only once F10/F11 define how they are approved and used; this feature does not enable any AI behavior.
- Egypt is the default country for phone normalization; Africa/Cairo remains the default timezone.
- Weekday ordering follows locale convention (Saturday-first for Arabic/Egypt, Sunday-first for English) — display only, no effect on stored data.
