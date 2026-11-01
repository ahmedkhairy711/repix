# Research: Business Profile, Working Hours & Onboarding Checklist

## Display name storage

- **Decision**: The display name is `tenants.name`, edited through the profile, like language and timezone.
- **Rationale**: A separate profile name would drift from the name in the workspace switcher. The slug is unaffected (FR-009).

## Profile creation for existing workspaces

- **Decision**: Backfill one row per tenant in the migration; new workspaces create it in the same transaction.
- **Rationale**: Every workspace has exactly one profile (FR-001, FR-008), so reads never need a missing-row branch.

## Optimistic concurrency

- **Decision**: Separate `version` and `hours_version` columns, written with a compare-and-set update.
- **Rationale**: Saving hours must not invalidate someone's open profile form, and a compare-and-set update cannot lose a race.

## Working hours storage

- **Decision**: One validated `jsonb` document; `NULL` means never set (FR-014).
- **Rationale**: Hours are always read and written whole, with no per-row queries before F10.

## Validation errors

- **Decision**: Field errors carry stable codes in `details`; the web maps codes to Arabic and English text.
- **Rationale**: Localized messages (FR-004) without the API knowing the UI language. The API remains the only validator.

## Open-now status

- **Decision**: Computed in the web client from hours and timezone with `Intl`, evaluated at render and each minute.
- **Rationale**: Display only in this feature, and always uses the timezone rules in effect at that moment. F11 can add a server copy if it needs one.

## Denied changes

- **Decision**: Reuse `workspace.role_denied` and `workspace.access_denied` from the existing guards rather than a new "profile change denied" action.
- **Rationale**: The guards already audit every denial before the handler runs, with actor and request ID.
