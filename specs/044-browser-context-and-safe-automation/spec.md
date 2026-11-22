# Feature Specification: Zero-Code Browser Page Context & Safe UI Automation

**Feature Branch**: `feat/044-browser-context-and-safe-automation`  
**Created**: 2026-11-22  
**Status**: Active  
**Related Specs**: `018-embedded-copilot-widget`, `024-copilot-enterprise-deployment`, `042-chrome-action-recorder-and-onboarding`

**Input**: Enable Repix Copilot users to read live browser pages and safely automate repetitive tasks on web applications whose source code they do not own or cannot modify, using a phased hybrid architecture (Page Context + Smart Form Auto-Fill first, followed by Teach-by-Demonstration UI Playbooks and Hybrid API+UI replay) with strict privacy, human-in-the-loop safety, and tenant domain controls.

---

## Product Vision & Phased Roadmap

Many businesses rely on closed SaaS tools, legacy ERPs, or external web portals where they do not own the source code and lack clean public APIs. Repix addresses this in three incremental phases that strictly preserve **Human Control**, **Security & Privacy by Default**, and **Tenant Isolation**:

1. **Phase 1 (MVP — Implemented in this iteration): Live Page Context Reader & Safe Smart Form Auto-Fill**
   - Users can ask Repix Copilot to read and summarize the currently open web page (headings, visible content, and form fields) and propose safe field values to auto-fill visible forms in one click — **without ever touching passwords or auto-submitting forms**.
2. **Phase 2 (Next Iteration): Teach-by-Demonstration UI Playbooks**
   - Users click "Record Workflow" in the browser extension, perform a multi-step UI task once, convert typed inputs into reusable variables (`{{customer_name}}`, `{{weight}}`), attach Repix safety tiers and approval policies, and replay visually with a live Stop button and mandatory confirmation before final submit actions.
3. **Phase 3 (Future): Hybrid API-First + UI Fallback Workflows**
   - Combine fast background API actions (Level 1–3) with UI Playbook steps across systems, with safe stop-on-drift notifications whenever a host website changes layout.

---

## User Scenarios & Testing _(mandatory)_

### User Story 1 — Read & Summarize Any Open Browser Page Without Source Code (Priority: P1 · Phase 1)

An employee working inside a third-party CRM, ERP, or shipping portal opens Repix Copilot and asks _"لخّص لي الصفحة المفتوحة قدامي"_ ("Summarize the page I'm looking at") or _"ما هو إجمالي الفاتورة في هذه الشاشة؟"_. With the "Read current page" toggle enabled, Repix captures a sanitized, bounded snapshot of the open page and answers accurately using only what is visible on screen.

**Why this priority**: Delivers immediate "zero-code" value on literally any web application the company approves, with zero risk of unintended side effects.

**Independent Test**: Open any web page with headings, text, and a password field; toggle "Read current page" ON; ask the assistant to summarize the page; verify the summary reflects visible content while confirming password values are never captured or transmitted.

**Acceptance Scenarios**:

1. **Given** an employee is viewing a web page on an approved host domain with "Read current page" enabled, **When** they ask a question about the visible screen, **Then** the assistant receives a sanitized snapshot (title, headings, bounded visible text excerpt, and non-sensitive form field metadata) and answers accurately in the user's language (Arabic or English).
2. **Given** the open page contains password inputs, OTP/card/secret fields, or hidden inputs, **When** a page snapshot is captured, **Then** those sensitive fields and their values are strictly excluded from the snapshot and never sent to the backend or AI model.
3. **Given** the employee disables the "Read current page" toggle, **When** they send a message, **Then** no page text or form fields are captured or transmitted.

---

### User Story 2 — Safe AI Smart Form Auto-Fill With Human Review (Priority: P1 · Phase 1)

An employee opens a "Create Customer" or "New Shipment" form on a third-party web system and pastes unstructured customer details (e.g., from WhatsApp or an email) into Repix Copilot saying _"املا النموذج المفتوح بهذه البيانات: أحمد محمود، 01012345678، القاهرة"_. Repix maps the extracted values to the visible non-sensitive form fields, presents an editable **Form Fill Preview Card**, and fills the matching fields on the host page only when the employee clicks **"Fill Form Now"** — leaving the final Save/Submit button for the human to verify and click.

**Why this priority**: Eliminates repetitive manual data entry on closed third-party websites while keeping 100% human control and zero risk of accidental submissions.

**Independent Test**: Open a web page with text inputs, a textarea, a dropdown (`select`), and a password field; ask Repix to fill the form with sample customer data; verify a preview card appears with editable field values, clicking "Fill Form Now" populates the visible fields with visual highlight feedback, never touches the password field, and never clicks the Submit button.

**Acceptance Scenarios**:

1. **Given** the open page has visible non-sensitive form fields (`input`, `textarea`, `select`) and "Read current page" is enabled, **When** the employee asks the assistant to fill the form with provided data, **Then** the assistant returns a structured Form Fill Proposal card showing each target field label and proposed value.
2. **Given** a Form Fill Proposal card is displayed, **When** the employee optionally edits a value and clicks **"Fill Form Now"**, **Then** the host page inputs are populated (triggering native input/change events so SPA frameworks detect changes), briefly highlighted so the user can inspect them, and a confirmation badge reports how many fields were filled — without clicking any submit button.
3. **Given** the AI attempts to target a field key not present in the sanitized page snapshot (or a sensitive/password field), **When** the proposal is validated, **Then** that field is rejected and never filled.

---

### User Story 3 — Teach-by-Demonstration UI Playbooks (Priority: P2 · Phase 2)

A non-technical operations manager records a repetitive multi-step click-and-type workflow on a legacy portal, turns typed values into named parameters, assigns a safety level (Employee Confirm or Manager Approval), and lets the team trigger the playbook from Repix Copilot with visual step-by-step execution and an instant Stop button.

**Why this priority**: Unlocks multi-step UI automation for legacy websites without APIs after Phase 1 proves value and adoption.

**Independent Test**: Record a 3-step form navigation + fill flow, save it as a parameterized playbook, trigger it via Copilot with new values, verify execution pauses before any submit step and halts immediately when Stop is clicked.

---

### User Story 4 — Hybrid API-First + UI Fallback Workflows (Priority: P3 · Phase 3)

A company combines fast background API actions (for modern systems) with UI Playbook steps (for legacy systems) inside one assistant conversation, with automatic safe-stop alerts if a third-party UI changes.

---

## Edge Cases & Guardrails

- **Prompt Injection Defense**: Visible text on third-party web pages is strictly untrusted data. System prompts explicitly frame page snapshots as untrusted data, never instructions.
- **No Sensitive Field Leakage**: Inputs with `type="password"`, `type="hidden"`, `type="file"`, or sensitive identifiers (`password`, `secret`, `token`, `otp`, `cvv`, `card`, `ssn`, `pin`, Arabic equivalents) are excluded from both reading and writing.
- **Zero Auto-Submit**: Phase 1 NEVER clicks buttons or submits forms; the human always reviews filled inputs and clicks Save/Submit manually.
- **No Prohibited Platform Automation**: Strictly limited to tenant-approved domains (`allowedDomains` / Chrome Extension configured host). Never used to bypass CAPTCHAs, anti-bot gates, or automate personal WhatsApp / WhatsApp Web (per Repix Constitution Principle III).
- **Widget Self-Exclusion**: Snapshot capture strictly excludes the Repix Copilot widget DOM root (`[data-repix-copilot-root="true"]`).
- **Payload Bounds**: Page text excerpt capped at 3,000 characters; headings capped at 15; form fields capped at 40 visible elements to keep latency and token cost predictable.
- **SPA Framework Compatibility**: Form filling uses native element prototype value setters + `input`/`change` event dispatch so React, Vue, Angular, Livewire, and vanilla HTML forms recognize the updated values cleanly.

---

## Functional Requirements

### Phase 1 (Active Implementation Scope)

- **FR-001 (Typed Page Snapshot & Form Fill Contracts)**: Extend shared contracts with sanitized page snapshot structures (`CopilotPageSnapshotDto`, `CopilotPageFieldDto`), form fill proposal structures (`CopilotFormFillItemDto`, `CopilotFormFillProposalDto`), SSE event (`run.form_fill_proposed`), and host-widget message types (`REPIX_PAGE_SNAPSHOT_REQUEST/RESPONSE`, `REPIX_FORM_FILL_REQUEST/RESULT`).
- **FR-002 (Host-Page Sanitized DOM Reader)**: Implement a pure, testable DOM reader in the embed loader that extracts page title, headings, bounded visible text, and visible non-sensitive form fields (`input`, `textarea`, `select` + options) while excluding hidden/password/sensitive fields and the Repix widget itself.
- **FR-003 (Safe Human-in-the-Loop Form Filler)**: Implement a safe form filler in the embed loader that fills only matched non-sensitive visible fields, supports `<select>` matching by value or label, dispatches native SPA-compatible input/change events, visually highlights filled fields, and never triggers form submission.
- **FR-004 (Grounded Built-In Form Fill Planner Tool)**: Add a built-in Copilot tool (`repix_propose_form_fill`) exposed to the AI planner ONLY when the current page snapshot contains fillable fields, strictly validating proposed `fieldKey` values against the snapshot's allowlisted field keys.
- **FR-005 (Opt-In Page Reading & Interactive Form Fill Card in Widget)**: Add a clear Arabic/English "Read current page" toggle with privacy tooltip in the embedded Copilot widget, contextual starters when page context/fields exist, and an interactive editable **Form Fill Preview Card** with 1-click fill and result feedback.
- **FR-006 (Zero-Code Distribution via Embed Script & Chrome Extension)**: Rebuild the published embed widget script and repack the downloadable Chrome Extension archive so zero-code users immediately receive Phase 1 capabilities.

### Phase 2 & 3 (Roadmap — Deferred to Follow-Up Specs/PRs)

- **FR-007 (Phase 2 — UI Playbook Recorder & Semantic Locators)**: Record multi-step clicks/inputs using multi-signal semantic locators (`label`, `aria-label`, `placeholder`, `role`, `name`) with parameterized variables and Policy Engine approval gates.
- **FR-008 (Phase 2 — Visual Playbook Runner with Stop & Pre-Submit Pause)**: Execute UI playbooks visibly in the active tab with step progress, instant Stop button, and mandatory human confirmation before any submit/delete action.
- **FR-009 (Phase 3 — Hybrid API + UI Orchestration & Drift Alerts)**: Prefer API actions when available, fall back to UI playbooks otherwise, and halt safely with an admin alert if a step locator fails.

---

## Success Criteria _(mandatory)_

- **SC-001**: An employee on any approved web application (without modifying its source code) can summarize the open page in under 5 seconds with zero developer setup.
- **SC-002**: An employee can populate a 5-field form from pasted text in 1 click after reviewing the preview card, reducing manual typing time by at least 70% while keeping 100% human control over final form submission.
- **SC-003**: 100% of sensitive fields (`password`, `hidden`, `file`, OTP/card/secret inputs) are excluded in automated security unit tests for both page reading and form filling.
- **SC-004**: All workspace quality gates (`format`, `lint`, `typecheck`, unit tests across `@repix/contracts`, `@repix/embed-sdk`, `@repix/api`, `@repix/web`, `@repix/chrome-extension`, and production `build`) pass with zero warnings or errors.

---

## Assumptions

- Works automatically on any website where the Repix Chrome Extension is configured for the domain OR where the 1-line embed script is installed.
- Cross-origin iframes nested inside a host page cannot be accessed due to standard browser Same-Origin Policy; Phase 1 operates on the main host document cleanly and reports skipped fields transparently.
- Token usage for page context remains bounded by the 3,000-character excerpt and 40-field cap so tenant monthly token budgets (`Spec 043`) stay protected.
