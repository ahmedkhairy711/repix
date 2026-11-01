# Feature Specification: WhatsApp Cloud API Provider & POC

**Feature Branch**: `008-whatsapp-cloud-api`

**Created**: 2026-11-01

**Status**: Approved

**Plan ID**: F05

**Input**: The Meta app, test number, and a delivered test template exist. Build the WhatsApp provider on `006` and `007` and prove inbound and outbound messaging against Meta (Execution Plan §8.1, Sprint 0 POC).

## Clarifications

### Session 2026-11-01

- Q: How is a channel connected before a connect UI exists? → A: A developer script connects the test number with credentials from the local environment. Self-serve onboarding is not assumed (decisions: "Self-serve Meta onboarding").
- Q: Which message types are supported? → A: Text in and out. Image, audio, video, document, and sticker arrive as attachment metadata. Everything else is kept as `unsupported`. Templates and media sending are out of scope.
- Q: What account identifies a channel? → A: The phone number ID, which Meta sends in every webhook as `metadata.phone_number_id`.
- Q: Graph API version? → A: `v25.0`, the version Meta's own dashboard generated for this app, configurable through `META_GRAPH_API_VERSION`.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Receive WhatsApp Messages (Priority: P1)

A customer messages the business's WhatsApp number, and Repix stores the message as a verified, routed event.

**Independent Test**: Recorded-shape fixtures through the contract suite, then a live message to the test number.

**Acceptance Scenarios**:

1. **Given** a request signed with the app secret in `X-Hub-Signature-256`, **When** it arrives, **Then** it is accepted; any other signature is rejected.
2. **Given** a subscription check with `hub.mode=subscribe` and the configured verify token, **When** it arrives, **Then** `hub.challenge` is returned; otherwise it is refused.
3. **Given** a text message, **When** it is parsed, **Then** the event carries the message ID, sender, phone number ID, text, sender profile name, and time.
4. **Given** a media message, **When** it is parsed, **Then** the event carries the media type, MIME type, media ID, and caption, without downloading the media.
5. **Given** a change for a field other than `messages`, **When** it is parsed, **Then** it yields no events and is not an error.

---

### User Story 2 - Reply on WhatsApp (Priority: P1)

Repix sends a text reply from the business number.

**Independent Test**: Stubbed Graph responses in unit tests, then a live reply to the tester inside the 24-hour window.

**Acceptance Scenarios**:

1. **Given** valid credentials, **When** a text is sent, **Then** the result carries Meta's message ID.
2. **Given** an expired token, **When** a text is sent, **Then** the result is a non-retryable failure with Meta's error code.
3. **Given** a rate limit, server error, timeout, or network failure, **When** a text is sent, **Then** the result is a retryable failure.

---

### User Story 3 - Track Delivery and Health (Priority: P2)

Delivery statuses arrive as events, and the connection's health can be checked.

**Acceptance Scenarios**:

1. **Given** a `sent`, `delivered`, `read`, or `failed` status, **When** it is parsed, **Then** a status event is produced, with Meta's error code for failures.
2. **Given** valid credentials, **When** health is checked, **Then** the channel is `connected`; an expired token gives `needs_attention` with Meta's code.

### Edge Cases

- One delivery may hold several entries, changes, messages, and statuses; each becomes an event.
- Several statuses share one message ID, so status event IDs combine message ID and status.
- An unknown status value is skipped instead of rejecting the whole delivery.
- Without `META_APP_SECRET` and `META_WEBHOOK_VERIFY_TOKEN`, the provider is not registered and its webhook returns 404.

## Requirements _(mandatory)_

- **FR-001**: Signatures MUST be HMAC-SHA256 of the raw body with the app secret, compared in constant time.
- **FR-002**: The verify token MUST be compared in constant time.
- **FR-003**: Graph requests MUST time out after 10 seconds and send the token only in the `Authorization` header.
- **FR-004**: The provider MUST pass the shared contract suite.
- **FR-005**: The access token MUST be stored only through the encrypted channel store.
- **FR-006**: Test fixtures MUST be synthetic; no real phone numbers or tokens in the repository.

## Success Criteria _(mandatory)_

- **SC-001**: Contract suite and unit tests pass.
- **SC-002**: A live message to the test number is stored as a processed event for the connected workspace.
- **SC-003**: A live reply reaches the tester's phone.

## Out of Scope

Templates, sending media, downloading media, conversations and inbox (F08/F09), connect UI, permanent system-user tokens, and duplicate-send protection, which needs the outbound attempts record planned for F09 because the Cloud API offers no idempotency key.
