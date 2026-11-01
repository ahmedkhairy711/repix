# Feature Specification: Contacts & Conversations Core

**Feature Branch**: `009-conversations-core`

**Created**: 2026-11-01

**Status**: Approved

**Plan ID**: F08

**Input**: "let's continue" after the WhatsApp POC. Turn processed webhook events into contacts, conversations, and messages, so the inbox (F09) has data to show.

## Clarifications

### Session 2026-11-01

- Q: One conversation per customer, or a new one per visit? → A: One per customer per channel. A closed conversation reopens when the customer writes again, and its version increases.
- Q: Who reads this data? → A: No endpoints here. Inbox reads, filters, and replies are F09.
- Q: Are contacts merged across channels? → A: No. A contact is one customer on one channel. Merging is out of scope.
- Q: What about statuses for messages Repix did not send? → A: Ignored, without an error.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Every Inbound Message Lands in a Conversation (Priority: P1)

A customer writes to a connected number, and the message is stored in that customer's conversation, in the right workspace, exactly once.

**Independent Test**: Run routed events through the handler and through the webhook pipeline, then read the stored rows.

**Acceptance Scenarios**:

1. **Given** a first message from a customer, **When** it is processed, **Then** a contact, an open conversation at version 1, and an inbound customer message are stored for that workspace and channel.
2. **Given** the same event processed twice, **When** the second run finishes, **Then** one message exists and the conversation is unchanged.
3. **Given** a later message from the same customer, **When** it is processed, **Then** it joins the same conversation and moves its last-message time forward; an older, late-arriving message does not move it back.
4. **Given** a closed conversation, **When** the customer writes again, **Then** it is open and its version is higher.
5. **Given** a message with a profile name, **When** it is processed, **Then** the contact name is updated; a message without one keeps the stored name.
6. **Given** a media message, **When** it is processed, **Then** its attachment metadata is stored, without media content.
7. **Given** the same customer ID on channels of two workspaces, **When** both write, **Then** each workspace gets its own contact and conversation.

---

### User Story 2 - Delivery Status Stays Accurate (Priority: P1)

Statuses for messages Repix sent update the message, without ever moving it backwards.

**Acceptance Scenarios**:

1. **Given** an outbound message, **When** `sent`, `delivered`, then `read` arrive, **Then** it ends `read`.
2. **Given** `read` arrives before `delivered`, **When** both are processed, **Then** it stays `read`.
3. **Given** a `failed` status after `sent`, **When** processed, **Then** it is `failed` with the provider's code; after `delivered` or `read` it is ignored.
4. **Given** a status for an unknown message, **When** processed, **Then** nothing changes and the event is processed without error.

### Edge Cases

- Two first messages from one new customer at once: one insert wins the unique constraint; the other attempt fails and the queue retries it.
- The last inbound time is kept separately, so F09 can tell whether WhatsApp's 24-hour reply window is open.
- A conversation that belongs to another workspace than the routed event fails the attempt instead of mixing data.

## Requirements _(mandatory)_

- **FR-001**: Contacts MUST be unique per channel and external contact ID; conversations per channel and external conversation ID; messages per channel and external message ID.
- **FR-002**: Every row MUST carry `tenant_id`.
- **FR-003**: One event MUST be written in one transaction.
- **FR-004**: Conversations MUST carry `status` and `version`, for later handoff checks.
- **FR-005**: Message source MUST distinguish customer, agent, AI, and messages sent outside Repix.
- **FR-006**: The handler MUST replace the placeholder in `007`.

## Success Criteria _(mandatory)_

- **SC-001**: A live WhatsApp message produces a contact, conversation, and message.
- **SC-002**: Idempotency, ordering, reopening, status, and cross-tenant tests pass.

## Out of Scope

Read APIs and UI (F09), assignment and handoff (F12), contact merging, contact editing, and backfilling events processed before this feature.
