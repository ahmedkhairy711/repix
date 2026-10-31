# UI Routes & Component Contracts: Team & RBAC (`003-team-rbac`)

## Routes (`apps/web/src/app/router.tsx`)

| Path                    | Guard                    | Component               | Behavior                                                                                                                                                                                         |
| :---------------------- | :----------------------- | :---------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/app`                  | `WorkspaceRequiredRoute` | `WorkspaceOverviewPage` | Inside shared `WorkspaceLayout` (Deep Navy sidebar with live `Overview` and `Team & Roles` links)                                                                                                |
| `/app/team`             | `WorkspaceRequiredRoute` | `TeamPage`              | Inside shared `WorkspaceLayout`; displays active member roster, role controls (`Owner`/`Admin`), and invite form + pending invitations (`Owner`/`Admin`)                                         |
| `/invitations/accept`   | Public / Session-aware   | `AcceptInvitationPage`  | Reads `?token=...`; if unauthenticated, offers "Continue with Google to accept invitation" (`returnTo` preserved); if authenticated, accepts token and navigates to `/app`                       |
| `/onboarding/workspace` | `ProtectedRoute`         | `CreateWorkspacePage`   | Fetches `GET /api/v1/invitations/mine`; if pending invitations exist for the user's Google email, displays prominent 1-click **Accept & Join Workspace** cards above the workspace creation form |

## Mandatory UI States & Design Rules

1. **Vector SVG Logo Exclusivity**: `<RepixLogo />` / `<RepixMark />` vector SVG components only; zero `.png` or raster brand logos.
2. **Bilingual RTL/LTR**: Full Arabic (`ar`, `dir="rtl"`, `IBM Plex Sans Arabic`) and English (`en`, `dir="ltr"`, `Inter Variable`) translations in `apps/web/src/lib/i18n/messages.ts` using logical CSS utilities (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`).
3. **Role-Aware Controls**:
   - `Owner`: Can invite `Owner` / `Admin` / `Agent`, copy one-time invite link, revoke pending invites, change member roles, and revoke members (with disabled/clear feedback when sole `Owner`).
   - `Admin`: Can invite `Admin` / `Agent`, copy one-time invite link, revoke non-`Owner` pending invites, update `Admin` ↔ `Agent` roles, and revoke non-`Owner` members.
   - `Agent`: Sees calm read-only notice + active team roster with role badges (icon + text + token color, never color alone).
4. **States Covered**: Loading skeleton/spinner, empty pending-invitations state, actionable error alerts (`MEMBER_ALREADY_ACTIVE`, `LAST_WORKSPACE_OWNER`, `INVITATION_EMAIL_MISMATCH`, `INVITATION_EXPIRED_OR_INACTIVE`), and pending/disabled mutation buttons.
