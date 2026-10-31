# Frontend UI Routes & UX Contract: Google Sign-In

## 1. Route Table (`apps/web/src/app/router.tsx`)

| Route                   | Guard                    | Behavior                                                                               |
| :---------------------- | :----------------------- | :------------------------------------------------------------------------------------- |
| `/login`                | `GuestRoute`             | Displays Google Sign-In card (`Continue with Google`), brand showcase, RTL/LTR & theme |
| `/register`             | Redirect                 | `<Navigate to="/login" replace />` (preserves legacy bookmarks cleanly)                |
| `/forgot-password`      | Redirect                 | `<Navigate to="/login" replace />`                                                     |
| `/reset-password`       | Redirect                 | `<Navigate to="/login" replace />`                                                     |
| `/onboarding/workspace` | `ProtectedRoute`         | `CreateWorkspacePage` — creates isolated workspace + `Owner` role for new Google users |
| `/app`                  | `WorkspaceRequiredRoute` | `WorkspaceShellPage` — redirects 0-workspace users to `/onboarding/workspace`          |

## 2. `/login` UI States (`LoginPage`)

1. **Idle / Ready**:
   - Prominent accessible button (`Continue with Google` / `المتابعة باستخدام Google`) featuring the official multi-color Google `G` vector icon + directional arrow (`rtl:-scale-x-100`).
   - Concise privacy & workspace onboarding reassurance note (verified Google identity, isolated business workspace created on next step).
2. **Redirecting / Pending**:
   - Clicking "Continue with Google" sets `redirecting = true`, disables the button to prevent double clicks, shows `Loader2` spinner (`Redirecting to Google…` / `جارٍ الانتقال إلى Google…`), and navigates to `/api/v1/auth/google/start?lang=${locale}`.
3. **OAuth Callback Alert States (`?error=...` query parameter on `/login`)**:
   - `oauth_cancelled`: Calm `info` alert (`Google sign-in was cancelled. You can try again anytime.`).
   - `unverified_email`: `error` alert (`Your Google account email must be verified before signing in to Repix.`).
   - `account_disabled`: `error` alert (`This account has been disabled. Contact your workspace owner or support.`).
   - `oauth_not_configured`: `error` alert (`Google Sign-In is not configured on the server yet. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in apps/api/.env.`).
   - `oauth_failed` (or unknown code): `error` alert (`Google sign-in could not be completed. Please try again.`).
4. **Arabic RTL & English LTR + Theme Support**:
   - Full logical CSS layout, `LocaleProvider` switcher (`ar` ↔ `en`), and `ThemeToggleButton` (`light` ↔ `dark`).
