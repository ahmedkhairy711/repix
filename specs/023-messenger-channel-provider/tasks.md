# Tasks: 023-messenger-channel-provider

- [x] T001 Add `ConnectChannelInputDto` to `packages/contracts/src/channels.ts` and build `@repix/contracts`.
- [x] T002 Implement `MessengerProvider` (`messenger.provider.ts`) and full contract + unit tests (`messenger.provider.spec.ts`), register it in `ChannelsModule`, and enforce Messenger 24-hour reply window in `reply-window.ts`.
- [x] T003 Add `ConnectChannelDto` and self-serve connect/refresh/disconnect endpoints (`POST`, `POST :channelId/refresh`, `DELETE :channelId`) to `ChannelsController`.
- [x] T004 Add live Postgres E2E tests in `apps/api/test/messenger.e2e-spec.ts` covering signed Messenger webhooks, inbox ingestion, grounded AI suggestion, Channels HTTP RBAC, and cross-tenant isolation.
- [x] T005 Build self-serve Channels page (`apps/web/src/features/channels/`), route `/app/settings/channels`, sidebar nav link, AR/EN i18n keys, and unit tests (`channels-page.test.tsx`).
- [x] T006 Run `pnpm format` and full `pnpm check` CI gate.
