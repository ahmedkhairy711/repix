# Tasks: Production Transactional Mailer (027-production-mailer)

- [x] T001 Add `RESEND_API_KEY`, `MAIL_FROM`, and `RESEND_API_URL` to `apps/api/src/config/env.validation.ts`, `apps/api/src/config/env.validation.spec.ts`, and `apps/api/.env.example`
- [x] T002 Create `apps/api/src/common/mail/mail-templates.ts` with HTML escaping and bilingual EN/AR invitation + Tier 2 approval HTML/text renderers
- [x] T003 Create `apps/api/src/common/mail/resend-mail.sender.ts` implementing `MailSender` over Resend HTTP API with 10s timeout and redacted logging
- [x] T004 Update `apps/api/src/common/mail/mail.module.ts` with factory routing between `ResendMailSender` and `LogOutboxMailSender`
- [x] T005 Add comprehensive unit tests in `apps/api/src/common/mail/resend-mail.sender.spec.ts` covering HTML escaping, AR/EN templates, HTTP dispatch, error handling, and secret/PII redaction
- [x] T006 Run full monorepo CI gate (`pnpm format`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, live Postgres `pnpm test:e2e`, `pnpm build`) and commit cleanly
