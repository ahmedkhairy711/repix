# HTTP Contract

Base: `/api/v1/workspaces/:workspaceId`. Guards: session, membership, role. Mutations require the CSRF header.

| Method | Path                      | Roles               | Result                |
| :----- | :------------------------ | :------------------ | :-------------------- |
| `GET`  | `/business-profile`       | owner, admin, agent | `BusinessProfileDto`  |
| `PUT`  | `/business-profile`       | owner, admin        | `BusinessProfileDto`  |
| `PUT`  | `/business-profile/hours` | owner, admin        | `BusinessProfileDto`  |
| `GET`  | `/onboarding-status`      | owner, admin, agent | `OnboardingStatusDto` |

## Errors

- `400 VALIDATION_ERROR`: `details` maps field to `BusinessFieldError` codes. Hours errors use `hours.<weekday>`.
- `401 UNAUTHENTICATED`, `403 TENANT_ACCESS_DENIED`, `403 INSUFFICIENT_ROLE`.
- `409 BUSINESS_PROFILE_VERSION_CONFLICT`: the supplied version is stale. Nothing is saved.
