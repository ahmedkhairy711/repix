# Feature Specification: Leads & Activities

**Feature Branch**: `012-leads`

**Created**: 2026-11-01

**Status**: Approved

**Plan ID**: F13

**Input**: "do the best and let's continue our work". Completes the plan's first vertical slice: incoming message, inbox, agent reply, lead.

## Clarifications

### Session 2026-11-01

- Q: How many leads per conversation? → A: At most one. Creating again returns the existing lead, which also covers the plan's "no duplicate leads on repeated events".
- Q: Who can work leads? → A: Owner, Admin, and Agent, as the plan's role table allows Agents to update leads.
- Q: Is there an AI summary? → A: Not yet; summaries arrive with F11.
- Q: Where are leads managed? → A: A panel beside the conversation, and a Leads page listing them by status.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Turn a Conversation Into a Lead (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a conversation, **When** a member creates a lead with an optional interest, **Then** it is New, linked to the conversation and contact, with a "created" history entry.
2. **Given** two create requests at once, **When** both finish, **Then** one lead exists.
3. **Given** another workspace's conversation, **When** a lead is requested, **Then** it is not found.

### User Story 2 - Follow the Lead Up (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a lead, **When** its status or interest changes, **Then** the change is saved and recorded with who and when.
2. **Given** a stale version, **When** a change is sent, **Then** it is refused and the latest version is shown.
3. **Given** a note, **When** it is added, **Then** it appears first in the history; a blank note is refused.

### User Story 3 - See the Pipeline (Priority: P2)

**Acceptance Scenarios**:

1. **Given** leads, **When** the Leads page opens, **Then** the 100 most recently updated show with status in words, filterable by status.
2. **Given** a lead row, **When** it is chosen, **Then** its conversation opens with the lead panel.

## Requirements _(mandatory)_

- **FR-001**: Leads and activities MUST be workspace-scoped with cross-tenant tests.
- **FR-002**: A conversation MUST have at most one lead (unique constraint).
- **FR-003**: Interest is at most 200 characters; notes 1 to 2000.

## Out of Scope

AI summaries, CRM webhooks (F16), lead assignment, deleting leads, and paging past 100.
