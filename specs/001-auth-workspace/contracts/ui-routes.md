# Web Route & UI State Contract (`001-auth-workspace`)

## Routes (`@repix/web`)

| Path                        | Access                                                                                       | Purpose                                                                                                                                                              |
| :-------------------------- | :------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/login`                    | Guest only (redirects to `/app` if authenticated)                                            | Email + password sign-in, language toggle (`ar` / `en`), link to `/forgot-password` and `/register`                                                                  |
| `/register`                 | Guest only                                                                                   | Full name, email, password + initial workspace setup (name, language, timezone)                                                                                      |
| `/forgot-password`          | Guest only                                                                                   | Email input → non-enumerating confirmation state                                                                                                                     |
| `/reset-password?token=...` | Public                                                                                       | New password + confirmation → redirects to `/login` with success banner                                                                                              |
| `/onboarding/workspace`     | Authenticated without active workspace (or creating an additional workspace)                 | Workspace name, optional slug preview, default language (`ar` / `en`), timezone (`Africa/Cairo` default)                                                             |
| `/app`                      | Authenticated + active workspace required (redirects to `/login` or `/onboarding/workspace`) | Workspace shell header with `RepixLogo`, active workspace badge & workspace switcher dropdown, language/RTL switcher, user role badge (`Owner`), and Sign Out button |

## Required States per Screen (`FR-013`)

1. **Initial session bootstrap loading**: Centered `RepixLogo` + accessible status skeleton while `GET /api/v1/auth/me` resolves.
2. **Client & server validation errors**: Field-associated error messages (`aria-describedby`, `aria-invalid="true"`) paired with error icon + text (never color alone).
3. **Submitting / disabled state**: Primary submit button (`rounded-sm` `12px`, `bg-primary`) disables and shows busy state during in-flight requests to prevent duplicate submissions.
4. **Rate-limited / network error banner**: Actionable alert banner with retry guidance.
5. **RTL / LTR parity**: Logical layout (`ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start`) across all forms, workspace switcher menu, and shell chrome; switching `ar` ↔ `en` updates `<html lang dir>` immediately without losing form state.
