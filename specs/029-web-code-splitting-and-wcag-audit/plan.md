# Implementation Plan: Web Route Code-Splitting & WCAG 2.1 AA Audit (029)

## Design Decisions

1. **Lazy Route Loading (`apps/web/src/app/router.tsx`)**:
   - Keep `GuestRoute`, `ProtectedRoute`, `WorkspaceRequiredRoute`, and `SessionBootstrapScreen` eager so auth redirects stay instant.
   - Use `React.lazy` for every feature page (`LoginPage`, `AcceptInvitationPage`, `CopilotEmbedPage`, `CreateWorkspacePage`, `WorkspaceLayout`, `WorkspaceOverviewPage`, `InboxPage`, `LeadsPage`, `KnowledgePage`, `TeamPage`, `AssistantPage`, `ActionStudioPage`, `BusinessProfilePage`, `ChannelsPage`, `AiSettingsPage`) via a clean helper `lazyNamed(...)` so named exports stay intact without modifying 15 page files.
   - Wrap `<Routes>` (or route outlets) in `<Suspense fallback={<RouteFallback />}>` using the vector `<RepixMark />` so `/embed/copilot` and `/login` load only their minimal chunk.

2. **Theme-Aware WCAG AA Semantic Status Tokens (`apps/web/src/styles/globals.css`)**:
   - Light mode (`:root`):
     - `--success: #166534` (6.36:1 on `#F5F1EF`, 7.13:1 on `#FFFFFF`, 5.65:1 on `#E9E4E0`)
     - `--warning: #92400e` (6.36:1 on `#F5F1EF`, 7.13:1 on `#FFFFFF`, 5.65:1 on `#E9E4E0`)
     - `--error: #b91c1c` (5.76:1 on `#F5F1EF`, 6.47:1 on `#FFFFFF`, 5.12:1 on `#E9E4E0`)
     - `--info: #1d4ed8` (5.97:1 on `#F5F1EF`, 6.70:1 on `#FFFFFF`, 5.31:1 on `#E9E4E0`)
     - `--destructive: #b91c1c` + `--destructive-foreground: #ffffff` (6.47:1)
     - `--input: #8c8680` (3.60:1 on `#FFFFFF` — WCAG 1.4.11 UI border PASS)
   - Dark mode (`.dark`):
     - `--success: #4ade80` (10.03:1 on `#17182B`)
     - `--warning: #fbbf24` (10.47:1 on `#17182B`)
     - `--error: #f87171` (6.32:1 on `#17182B`)
     - `--info: #60a5fa` (6.87:1 on `#17182B`)
     - `--destructive: #dc2626` + `--destructive-foreground: #ffffff` (4.83:1)
     - `--input: #6b6d8f` (3.50:1 on `#17182B` — WCAG 1.4.11 UI border PASS)
   - Map `--color-success: var(--success)`, `--color-warning: var(--warning)`, `--color-error: var(--error)`, `--color-info: var(--info)` in `@theme inline` so every existing `text-success`, `bg-error/10`, `border-warning`, etc. automatically becomes WCAG AA compliant in BOTH Light and Dark themes!
