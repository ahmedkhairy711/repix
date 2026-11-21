# Implementation Plan: AI Assistant-First Launch Mode (033)

1. Add `apps/web/src/lib/feature-flags.ts` exporting `isMessagingChannelsEnabled(rawFlag)` and `MESSAGING_CHANNELS_ENABLED`.
2. Gate nav items in `workspace-side-nav.tsx`, unread polling in `workspace-shell-page.tsx`, onboarding steps in `workspace-overview-page.tsx`, analytics cards in `workspace-analytics-grid.tsx`, and routes in `router.tsx`.
3. Set `VITE_ENABLE_MESSAGING_CHANNELS=false` on Vercel project `repix-web`.
