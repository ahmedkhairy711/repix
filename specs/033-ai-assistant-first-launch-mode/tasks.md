# Tasks: AI Assistant-First Launch Mode (033)

- [x] T001 Add `apps/web/src/lib/feature-flags.ts` + unit test and document `VITE_ENABLE_MESSAGING_CHANNELS` in `apps/web/.env.example`
- [x] T002 Gate Inbox, Leads, and Channels in `workspace-side-nav.tsx`, `workspace-shell-page.tsx`, `workspace-overview-page.tsx`, `workspace-analytics-grid.tsx`, and `router.tsx`
- [x] T003 Set `VITE_ENABLE_MESSAGING_CHANNELS=false` on Vercel `repix-web` and verify full web lint/typecheck/tests/build
