# Feature Specification: Webhook Event Ingestion & Queue

**Feature Branch**: `007-webhook-ingestion`

**Created**: 2026-11-01

**Status**: Approved

**Plan ID**: F07

**Input**: "ok do it", continuing the plan: receive channel webhooks reliably, without Meta credentials, on top of `006-channel-provider-contracts`.

## Clarifications

### Session 2026-11-01

- Q: What does a signed but structurally invalid payload return? → A: 200, stored as `invalid`. Rejecting it would only cause redelivery of something that will never parse.
- Q: Events for an unknown or disconnected account? → A: 200, stored as `unroutable` with no tenant and never processed. They are not replayed automatically.
- Q: What happens to events after processing, before F08 exists? → A: A replaceable handler receives them. The default does nothing, and no provider is registered yet, so no real traffic can reach it.
- Q: Who inspects failures? → A: Owner and Admin of the workspace. Platform-wide views belong to F15.
- Q: Is raw payload retention decided here? → A: No. Raw payloads hold personal data, and retention is decided with the PDPL review before any commercial pilot.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Never Lose or Duplicate an Incoming Event (Priority: P1)

A customer messages a business. The event is verified, stored, acknowledged quickly, and processed in the background exactly once, even if the provider redelivers it or Redis is briefly down.

**Independent Test**: Post signed payloads through HTTP with a fake provider and observe stored rows and handler calls.

**Acceptance Scenarios**:

1. **Given** a valid signature, **When** a payload arrives, **Then** each event is stored with its raw payload, the response is 200, and the handler runs in the background.
2. **Given** a missing or wrong signature, **When** a payload arrives, **Then** the response is 401 and nothing is stored or queued.
3. **Given** a redelivered event, **When** it arrives, **Then** the response is 200, one row exists, and the handler ran once.
4. **Given** one delivery with several events, **When** it arrives, **Then** each event is stored, and known ones are skipped.
5. **Given** Redis is unavailable, **When** a signed payload arrives, **Then** the event is stored, the response is still 200, and a later sweep queues it.
6. **Given** a provider subscription check with the right token, **When** it arrives, **Then** the provider's challenge is returned as plain text; otherwise the response is 403.
7. **Given** a provider with no implementation, **When** any webhook call arrives, **Then** the response is 404.

---

### User Story 2 - Recover From Processing Failures (Priority: P1)

Temporary failures retry with exponential backoff. Exhausted events stay visible and can be replayed.

**Independent Test**: Use a failing handler and run events to exhaustion, then replay.

**Acceptance Scenarios**:

1. **Given** a handler that throws, **When** attempts remain, **Then** the event returns to `received` with its attempt count and error code.
2. **Given** the final attempt fails, **When** it finishes, **Then** the event is `failed` and no further job can run it.
3. **Given** a worker crash during processing, **When** the sweep runs later, **Then** the stale event is queued again.
4. **Given** a job for an already processed event, **When** it runs, **Then** the handler is not called.

---

### User Story 3 - Inspect and Replay Failed Events (Priority: P2)

An Owner or Admin lists failed events and replays one. Responses never include raw payloads.

**Independent Test**: Call both endpoints as each role and from another workspace.

**Acceptance Scenarios**:

1. **Given** an Owner or Admin, **When** they list failed events, **Then** they see only their workspace's, without payloads.
2. **Given** an Agent or a member of another workspace, **When** they call either endpoint, **Then** the response is 403.
3. **Given** a failed event, **When** it is replayed, **Then** attempts reset, it is queued, and an audit record is written.
4. **Given** an event that is not failed, **When** it is replayed, **Then** the response is 409.
5. **Given** another workspace's event ID in the caller's own workspace route, **When** it is replayed, **Then** the response is 404.

### Edge Cases

- Malformed JSON is rejected with 400 by the body parser before anything is stored.
- A signed invalid payload redelivered is stored once, keyed by a hash of its bytes.
- Error codes store the error's name only, because messages can quote customer content.
- Processing order is not guaranteed; events carry `occurredAt` so F08 can order them.
- Handlers may run again after a crash between handling and marking done, so F08 handlers MUST be idempotent.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: `POST /api/v1/webhooks/:provider` MUST verify the signature over raw bytes before anything else touches the payload.
- **FR-002**: Webhook routes MUST be exempt from the browser CSRF header and the shared rate limit, and MUST NOT use sessions.
- **FR-003**: Provider + external event ID MUST be unique.
- **FR-004**: The request handler MUST NOT run event handlers, AI, or outbound calls.
- **FR-005**: A queue failure MUST NOT fail the request once the event is stored.
- **FR-006**: Workers MUST atomically claim events, and retry up to 5 times with exponential backoff.
- **FR-007**: A sweep MUST queue events left in `received`, and recover events stuck in `processing`.
- **FR-008**: The provider contract MUST gain `verifySubscription`.
- **FR-009**: Routed events MUST carry the tenant and channel of the owning connected channel.
- **FR-010**: Logs MUST NOT include payloads, and API responses MUST NOT include raw payloads.
- **FR-011**: `REDIS_URL` MUST be required in production.

### Key Entities

- **Webhook Event**: one provider event: raw payload, external IDs, routing, status, attempts, last error code.

## Success Criteria _(mandatory)_

- **SC-001**: Duplicate, invalid-signature, and queue-outage tests pass over HTTP.
- **SC-002**: A real Redis-backed test proves an event travels from HTTP to handler.
- **SC-003**: Cross-tenant tests prove failed events cannot be read or replayed across workspaces.

## Out of Scope

Real providers (F05/F06), contacts and conversations (F08), platform-wide queue dashboards (F15), and raw payload retention.

## Assumptions

- Provider event IDs are stable across redeliveries; F05/F06 POCs verify this against Meta.
