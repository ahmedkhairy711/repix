# Implementation Plan: Production Transactional Mailer (027-production-mailer)

## Architecture & Design Decisions

1. **Zero-Dependency Native HTTP Adapter (No Premature Complexity)**:
   - Use Node 22's built-in `fetch` + `AbortSignal.timeout(10_000)` to call Resend's `POST /emails` endpoint directly instead of adding an external SDK dependency.
   - Keep `ResendMailSender` focused purely on transport, timeout handling, and redacted structured logging; isolate HTML/text formatting and escaping in `mail-templates.ts` for easy unit testing and Clean Code modularity (`max-lines <= 420`, `max-classes-per-file: 1`).

2. **Safe Test & Local Dev Fallback**:
   - Existing E2E tests resolve `LogOutboxMailSender` directly via `app.get(LogOutboxMailSender)` in `NODE_ENV=test`.
   - `MailModule` registers both `LogOutboxMailSender` and `ResendMailSender` and wires `MAIL_SENDER` via `useFactory`:
     - If `NODE_ENV !== 'test'` and `RESEND_API_KEY` is non-empty → `ResendMailSender`
     - Otherwise → `LogOutboxMailSender`

3. **Security & Privacy (Constitution §II)**:
   - Strictly HTML-escape every interpolated string (`&`, `<`, `>`, `"`, `'`) in HTML templates and validate URLs (`http:`/`https:`) before inserting into `href`.
   - Never log `RESEND_API_KEY`, `payload.rawToken`, `payload.inviteUrl`, or `payload.toEmail`.
   - In production (`NODE_ENV=production`), require `RESEND_API_URL` to use `https://`.

## Files to Create / Modify

- Modify `apps/api/src/config/env.validation.ts` + `apps/api/src/config/env.validation.spec.ts` + `apps/api/.env.example`
- Create `apps/api/src/common/mail/mail-templates.ts`
- Create `apps/api/src/common/mail/resend-mail.sender.ts`
- Create `apps/api/src/common/mail/resend-mail.sender.spec.ts`
- Modify `apps/api/src/common/mail/mail.module.ts`
