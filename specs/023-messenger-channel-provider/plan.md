# Implementation Plan: 023-messenger-channel-provider

1. **Contracts (`@repix/contracts`):**
   - Add `ConnectChannelInputDto` to `packages/contracts/src/channels.ts` and rebuild `@repix/contracts`.
2. **Messenger Provider (`@repix/api`):**
   - Implement `apps/api/src/modules/channels/providers/messenger/messenger.provider.ts` mirroring `WhatsAppProvider` security invariants (HMAC-SHA256, constant-time verify token, strict SSRF host allowlist, Bearer header auth, Meta error classification).
   - Add `apps/api/src/modules/channels/providers/messenger/messenger.provider.spec.ts` running `runChannelProviderContractSuite` + Messenger-specific edge cases.
   - Register `MessengerProvider` in `apps/api/src/modules/channels/channels.module.ts`.
   - Enforce 24-hour standard reply window for `messenger` in `apps/api/src/modules/conversations/reply-window.ts` + `reply-window.spec.ts`.
3. **Self-Serve Channels HTTP Endpoints (`@repix/api`):**
   - Add `apps/api/src/modules/channels/dto/channels.dto.ts` (`ConnectChannelDto`).
   - Extend `apps/api/src/modules/channels/channels.controller.ts` with `POST`, `POST :channelId/refresh`, and `DELETE :channelId` guarded by `@Roles(TenantRole.Owner, TenantRole.Admin)` and `@ApiSecurity('csrf-header')`.
4. **Live Postgres E2E Tests (`@repix/api`):**
   - Add `apps/api/test/messenger.e2e-spec.ts` exercising real `MessengerProvider` (with stubbed Graph `fetch`), real HMAC-signed `POST /api/v1/webhooks/messenger`, subscription verification `GET /api/v1/webhooks/messenger`, ingestion into Unified Inbox, grounded AI suggestion, and Channels HTTP CRUD + RBAC + cross-tenant isolation.
5. **Self-Serve Channels Management UI (`@repix/web`):**
   - Add `apps/web/src/features/channels/channels-api.ts`, `channels-page.tsx`, and `channels-page.test.tsx`.
   - Wire route `/app/settings/channels` in `apps/web/src/app/router.tsx` and navigation entry in `apps/web/src/features/workspace/workspace-shell-page.tsx`.
   - Add AR/EN i18n copy in `apps/web/src/lib/i18n/messages.ts`.
6. **Verification:**
   - Run `pnpm format` and full `pnpm check` CI gate.
