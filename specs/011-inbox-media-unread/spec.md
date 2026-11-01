# Feature Specification: Inbox Images, Unread Tracking & Alerts

**Feature Branch**: `011-inbox-media-unread`

**Created**: 2026-11-01

**Status**: Approved

**Plan ID**: F09 follow-up

**Input**: "ok do the best", choosing on-demand image viewing, and asking whether the inbox has notifications and unread markers. It had neither.

## Clarifications

### Session 2026-11-01

- Q: Are images stored? → A: No. They are fetched from the channel each time they are opened, so no customer media is kept before the PDPL review. This resolves the attachments decision for images only.
- Q: Which media shows inline? → A: JPEG, PNG, and WebP images and stickers up to 5 MB. Video, audio, and documents keep their labels.
- Q: Is unread per team or per member? → A: Per member. Each person sees what they have not read.
- Q: What do notifications show? → A: A generic "New customer message", only when the tab is hidden and only after the member turns alerts on. No names or message text, so nothing leaks on a shared screen.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - See Customer Photos (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a customer photo, **When** the conversation is opened, **Then** the photo shows inline and opens full size in a new tab.
2. **Given** a photo the channel no longer has, **When** it is shown, **Then** "Photo no longer available" replaces it.
3. **Given** another workspace's member, **When** they request the photo, **Then** access is denied.
4. **Given** a download link outside Meta's media domain, **When** it is returned, **Then** it is refused (SSRF).

---

### User Story 2 - Know What Is Unread (Priority: P1)

**Acceptance Scenarios**:

1. **Given** new customer messages, **When** a member views the list, **Then** the conversation shows bold text and an unread count.
2. **Given** unread conversations, **When** any page is open, **Then** the Inbox link and tab title show how many.
3. **Given** a member opens a conversation or replies, **When** it is visible, **Then** it is read for that member only.
4. **Given** a closed conversation, **When** counting, **Then** it is not included.

---

### User Story 3 - Get Alerted (Priority: P2)

**Acceptance Scenarios**:

1. **Given** alerts turned on and the tab hidden, **When** the unread count grows, **Then** one generic browser notification appears; clicking it opens Inbox.
2. **Given** alerts not yet chosen, **When** Inbox is open, **Then** a "Turn on alerts" button asks for permission only when pressed.

## Requirements _(mandatory)_

- **FR-001**: Media MUST be downloaded only by the API with the channel token, from `*.fbsbx.com` over HTTPS, without redirects.
- **FR-002**: Responses MUST set `Cache-Control: private, max-age=300` and `X-Content-Type-Options: nosniff`, and only allow image types.
- **FR-003**: Unread counts MUST be scoped to the workspace and the member, capped at 99.

## Success Criteria _(mandatory)_

- **SC-001**: API, provider, and screen tests pass, including cross-tenant and SSRF cases.
- **SC-002**: A live WhatsApp photo shows in the inbox.

## Out of Scope

Storing media, video and document previews, sounds, email or push notifications, and team-wide read state.
