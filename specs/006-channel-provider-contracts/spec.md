# Feature Specification: Channel Provider Contracts & Encrypted Channel Store

**Feature Branch**: `006-channel-provider-contracts`

**Created**: 2026-11-01

**Status**: Approved

**Plan ID**: F04. Spec numbers diverged from plan IDs after `002-google-oauth` and `005-ui-refresh`.

**Input**: "Continue the plan" while Meta developer setup is paused. F04 is the next P0 item that does not need Meta credentials.

## Clarifications

### Session 2026-11-01

- Q: Does F04 call Meta? → A: No. Real providers, payload mapping, and connect flows belong to F05/F06, after the POCs verify Meta behavior (Constitution III).
- Q: Can one external account belong to two workspaces? → A: No. Webhooks route by provider + external account, so that pair is globally unique. Moving an account between workspaces is a support operation, out of scope.
- Q: Who can see channels? → A: All workspace roles can read status. Connect and disconnect are service-level until F05/F06 add an Owner/Admin flow.
- Q: Are attachments downloaded? → A: No. Normalized events carry metadata only, per the deferred attachments decision.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Add a Channel Without Touching Core Code (Priority: P1)

An engineer adding WhatsApp or Messenger implements one contract and registers one provider. Webhook, conversation, and inbox code only ever see normalized events, so provider payload shapes stay inside the provider.

**Independent Test**: Run the reusable contract suite against the in-memory fake provider.

**Acceptance Scenarios**:

1. **Given** a provider, **When** a correctly signed body is verified, **Then** the result is true; a missing or wrong signature, or a changed body, returns false without throwing.
2. **Given** a valid payload, **When** it is parsed, **Then** every event has provider, external event ID, external channel account ID, kind, and timestamp; message events also have external conversation, contact, and message IDs, direction, and type.
3. **Given** a malformed payload, **When** it is parsed, **Then** an `InvalidChannelPayloadError` is thrown and its message contains no payload content.
4. **Given** an unsupported message type, **When** it is parsed, **Then** the event is kept with type `unsupported`, so it is not silently lost.
5. **Given** a send that fails, **When** the result returns, **Then** it states whether a retry is safe, and it does not throw for provider-level rejections.
6. **Given** a provider kind with no registered implementation, **When** it is resolved, **Then** an explicit error is raised.

---

### User Story 2 - Keep Channel Credentials Safe (Priority: P1)

A business connects a channel, and its access tokens are stored so that a database leak alone reveals nothing, and one workspace can never use another's credentials.

**Independent Test**: Connect a channel through the service, read the stored row directly, and confirm the plaintext is absent and the credentials decrypt only for the owning workspace.

**Acceptance Scenarios**:

1. **Given** connected credentials, **When** the stored row is read, **Then** it contains no plaintext token.
2. **Given** a ciphertext copied to another channel or workspace, **When** it is decrypted, **Then** decryption fails.
3. **Given** Workspace B, **When** it requests Workspace A's channel or credentials, **Then** the channel is reported as not found.
4. **Given** an external account connected to Workspace A, **When** Workspace B connects the same account, **Then** the request is rejected and Workspace A's channel is unchanged.
5. **Given** a connect or disconnect, **When** it completes, **Then** an audit record exists without credentials.
6. **Given** a disconnect, **When** it completes, **Then** the credentials are deleted and status is `disconnected`.
7. **Given** production without a valid 32-byte key, **When** the API boots, **Then** it refuses to start.

---

### User Story 3 - See Channel Status (Priority: P2)

Any workspace member can list the workspace's channels and connection status, and the API never returns credentials.

**Independent Test**: Call the list endpoint as each role and as a member of another workspace.

**Acceptance Scenarios**:

1. **Given** an Owner, Admin, or Agent, **When** they list channels, **Then** they get their workspace's channels with no credential fields.
2. **Given** a signed-out user or a member of another workspace, **When** they list channels, **Then** the request is rejected with 401 or 403.
3. **Given** a provider reporting an expired credential, **When** status is refreshed, **Then** the channel shows `needs_attention` with the provider's error code and the check time.

### Edge Cases

- Corrupted ciphertext or a wrong key: credentials are reported unavailable, with no secret in the error.
- Reconnecting the same account in the same workspace: updates the channel and replaces its credentials.
- Provider status check throws: the channel is marked `needs_attention` with a generic code.
- Two workspaces connect one account concurrently: the unique constraint admits one; the other gets a conflict.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The API MUST define a `ChannelProvider` contract with `verifyWebhook`, `parseIncomingEvent`, `sendTextMessage`, and `getConnectionStatus`.
- **FR-002**: `verifyWebhook` MUST take raw body bytes and headers.
- **FR-003**: `sendTextMessage` MUST take an idempotency key and return a typed sent or failed result.
- **FR-004**: Multi-tenant calls MUST receive credentials as input; providers MUST NOT hold per-tenant state.
- **FR-005**: A reusable contract suite MUST exist for F05/F06 to run against their providers.
- **FR-006**: Credentials MUST be encrypted with AES-256-GCM, a fresh IV per write, and authenticated data binding tenant and channel.
- **FR-007**: The key MUST come from `CREDENTIALS_ENCRYPTION_KEY`, required in production.
- **FR-008**: Every channel query MUST be scoped by tenant.
- **FR-009**: Provider + external account ID MUST be globally unique.
- **FR-010**: `GET /api/v1/workspaces/:workspaceId/channels` MUST allow Owner, Admin, and Agent.
- **FR-011**: Logs and audit records MUST NOT contain credentials or ciphertext.

### Key Entities

- **Channel**: a workspace's connected account: provider, external account ID, display name, status, last error code, last check.
- **Channel Credential**: one encrypted secret payload per channel.
- **Normalized Event**: the provider-neutral message or delivery-status event.

## Success Criteria _(mandatory)_

- **SC-001**: The contract suite passes against the fake provider.
- **SC-002**: Cross-tenant tests prove no channel or credential crosses a workspace boundary.
- **SC-003**: No plaintext credential appears in stored rows, API responses, or audit records.
- **SC-004**: Nothing outside `providers/` depends on a Meta payload shape.

## Out of Scope

Meta API calls, payload mapping, webhook endpoints including the subscription challenge, webhook persistence and queues (F07), connect UI, key rotation tooling, and moving accounts between workspaces.

## Assumptions

- The contract is revisited if the F05/F06 POCs reveal behavior it cannot express.
- No channel can be connected in a deployed environment until a real provider is registered.
