# Feature Specification: Unified Inbox & Manual Reply

**Feature Branch**: `010-unified-inbox`

**Created**: 2026-11-01

**Status**: Approved

**Plan ID**: F09

**Input**: "let's continue" after `009-conversations-core`. Give the team one screen to read customer conversations and reply.

## Clarifications

### Session 2026-11-01

- Q: How does the inbox stay current? → A: Polling: the list every 5 seconds, the open conversation every 4. It is the simplest reliable option the decisions log asks for; Server-Sent Events can replace it when load needs it.
- Q: Who can reply? → A: Owner, Admin, and Agent. Assignment and per-agent visibility are F12.
- Q: What happens outside WhatsApp's 24-hour window? → A: The reply box is replaced by an explanation. Template messages are out of scope.
- Q: Is a reply sent inside the request? → A: No. It is stored as pending and sent by a queue worker with retries, like inbound events.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - See Every Conversation in One List (Priority: P1)

A team member opens Inbox and sees the workspace's conversations, newest activity first, filtered by Open, Pending, or Closed, and can search by name or number.

**Independent Test**: List conversations through the API and the screen with seeded data.

**Acceptance Scenarios**:

1. **Given** conversations in a workspace, **When** a member opens Inbox, **Then** they see each with contact, channel, last message, and time, newest first.
2. **Given** a search term, **When** it is entered, **Then** only conversations whose contact name or number contains it are listed.
3. **Given** more than 30 conversations, **When** the member loads more, **Then** the next page appears without repeats.
4. **Given** no conversations, **When** Inbox opens, **Then** an empty state explains where messages come from.
5. **Given** another workspace's member, **When** they request this workspace's conversations, **Then** access is denied.

---

### User Story 2 - Read and Reply (Priority: P1)

A team member opens a conversation, reads it in order, and replies. The reply shows its delivery state in words and can be resent if it fails.

**Acceptance Scenarios**:

1. **Given** an open conversation, **When** it is opened, **Then** messages show oldest first, grouped by day, with sender and delivery state.
2. **Given** a reply, **When** it is sent, **Then** it appears as Sending, then Sent, Delivered, or Read as the channel reports.
3. **Given** the same send retried by the browser, **When** it reaches the API, **Then** one message exists and the customer receives it once.
4. **Given** a permanent channel rejection, **When** sending finishes, **Then** the reply shows Not sent with Send again.
5. **Given** a temporary failure, **When** sending, **Then** it is retried up to 5 times with increasing delays.
6. **Given** a WhatsApp conversation whose customer last wrote over 24 hours ago, **When** it is opened, **Then** the reply box is replaced by an explanation, and the API refuses replies.
7. **Given** a disconnected channel, **When** a reply is sent, **Then** it is refused with an explanation and the draft is kept.

---

### User Story 3 - Track Conversation Status (Priority: P2)

A team member sets a conversation to Open, Pending, or Closed.

**Acceptance Scenarios**:

1. **Given** a conversation, **When** its status changes, **Then** it moves to that list and its version increases.
2. **Given** a stale version, **When** the status changes, **Then** it is refused and the latest version is shown.

### Edge Cases

- Statuses that arrive before the send result is stored are lost, so a reply can stay Sent. Rare; noted in research.
- A worker crash after the channel accepted a reply can send it twice, because WhatsApp has no idempotency key.
- Mixed Arabic and English names and numbers keep their reading direction in both layouts.

## Requirements _(mandatory)_

- **FR-001**: All endpoints MUST be tenant-scoped, with 404 for another workspace's conversation IDs.
- **FR-002**: Replies MUST be at most 4096 characters and not blank.
- **FR-003**: A client message ID MUST make a reply request idempotent.
- **FR-004**: Responses MUST NOT include credentials, raw payloads, or media content.
- **FR-005**: The screen MUST meet loading, empty, error, and pending states, keyboard use, and Arabic and English layouts.

## Success Criteria _(mandatory)_

- **SC-001**: API and screen tests pass, including cross-tenant cases.
- **SC-002**: The screen passes automated accessibility, overflow, and overlap checks in both languages, both themes, and at 320, 768, and 1440 pixels.
- **SC-003**: A live WhatsApp conversation can be read and answered from the screen.

## Out of Scope

Assignment and handoff (F12), AI replies (F11), templates, sending media, unread counts, notifications, and realtime push.
