# Feature Specification: Production Transactional Mailer (Resend Adapter)

**Feature Branch**: `feat/knowledge-base` (027-production-mailer)  
**Created**: 2026-11-21  
**Status**: In Progress

## Overview

Repix currently dispatches workspace invitations (`WorkspaceInvitationMailPayload`) and Tier 2 Copilot approval alerts (`ApprovalNotificationMailPayload`) through the `MAIL_SENDER` port using `LogOutboxMailSender`, which records payloads in memory for tests and logs metadata in development. To go live in production, Repix needs a real transactional email adapter behind `MAIL_SENDER` that sends clean, bilingual (Arabic RTL / English LTR) HTML and plain-text emails via Resend's official REST API without introducing heavy third-party SDK dependencies or breaking existing automated tests.

## User Scenarios & Testing

### User Story 1 - Real Workspace Invitations in Production (Priority: P1)

As a workspace owner or admin inviting a teammate, I want the invitee to receive a branded email in their preferred language (`ar` or `en`) with a clickable invitation link so they can join the workspace directly.

**Acceptance Scenarios**:

1. **Given** `RESEND_API_KEY` is configured and `NODE_ENV` is not `test`, **When** `MAIL_SENDER.sendWorkspaceInvitationEmail` is called, **Then** Repix sends a `POST` request to the Resend Emails API with `Authorization: Bearer <RESEND_API_KEY>`, `from: MAIL_FROM`, `to: [payload.toEmail]`, localized `subject`, sanitized `html` (RTL for `ar`, LTR for `en`), and plain-text `text` fallback.
2. **Given** `RESEND_API_KEY` is empty (local development) or `NODE_ENV === 'test'`, **When** `MAIL_SENDER` is resolved, **Then** Repix transparently routes to `LogOutboxMailSender` so local development works zero-config and E2E tests continue reading `LogOutboxMailSender` outboxes reliably.

### User Story 2 - Tier 2 Copilot Approval Alerts in Production (Priority: P1)

As a workspace approver, I want to receive a transactional email when a high-risk Copilot action requires my approval, showing the workspace name, action name, requester, summary, and a direct review link.

**Acceptance Scenarios**:

1. **Given** `RESEND_API_KEY` is configured and `NODE_ENV !== 'test'`, **When** `MAIL_SENDER.sendApprovalNotificationEmail` is called, **Then** Repix dispatches an HTML + plain-text alert email via Resend with all dynamic fields HTML-escaped against injection.

### User Story 3 - Fail-Fast Env Validation & Zero Secret/PII Leakage (Priority: P1)

As a platform operator, I want invalid mail configuration to fail fast at boot and guarantee that raw invitation tokens, invite URLs, recipient emails, and API keys are never written to application logs.

**Acceptance Scenarios**:

1. **Given** invalid `RESEND_API_URL` (non-HTTP/HTTPS) or `MAIL_FROM` missing `@`, **When** `validateEnv` runs, **Then** startup fails with a descriptive error.
2. **Given** Resend returns a non-2xx error or times out, **When** `ResendMailSender` handles the failure, **Then** it logs only the HTTP status / safe context (never `rawToken`, `inviteUrl`, `toEmail`, or `RESEND_API_KEY`) and throws an Error so callers/retries can react appropriately.

## Functional Requirements

- **FR-001**: Add `RESEND_API_KEY` (default `''`), `MAIL_FROM` (default `'Repix <no-reply@repix.ai>'`), and `RESEND_API_URL` (default `'https://api.resend.com/emails'`) to `apps/api/src/config/env.validation.ts` and `apps/api/.env.example`.
- **FR-002**: Validate that `MAIL_FROM` contains `@` and `RESEND_API_URL` starts with `https://` (or `http://` outside production).
- **FR-003**: Implement pure template rendering in `apps/api/src/common/mail/mail-templates.ts` with strict HTML escaping, Arabic (`dir="rtl"`) & English (`dir="ltr"`) invitation templates, and Tier 2 approval alert templates, plus plain-text fallbacks.
- **FR-004**: Implement `ResendMailSender` in `apps/api/src/common/mail/resend-mail.sender.ts` using native Node `fetch` with a 10s `AbortSignal.timeout(10_000)` and zero secret/PII logging.
- **FR-005**: Update `MailModule` (`apps/api/src/common/mail/mail.module.ts`) to keep `LogOutboxMailSender` registered/exported and provide `MAIL_SENDER` via a factory returning `ResendMailSender` only when `RESEND_API_KEY.length > 0 && NODE_ENV !== 'test'`.
- **FR-006**: Keep all files ≤ 420 logical lines, strict TypeScript (`no-explicit-any`), and covered by unit tests in `mail-templates.spec.ts` / `resend-mail.sender.spec.ts` and `env.validation.spec.ts`.
