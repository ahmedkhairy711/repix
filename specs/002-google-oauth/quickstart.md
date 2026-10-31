# Quickstart & Validation Guide: Google Sign-In (`002-google-oauth`)

## 1. Prerequisites

1. Start local PostgreSQL 17 & Redis 8:
   ```bash
   pnpm infra:up
   ```
2. Configure Google OAuth 2.0 Web Client credentials in `apps/api/.env` (from Google Cloud Console → _APIs & Services → Credentials → OAuth 2.0 Client IDs_):
   - **Authorized JavaScript origins**: `http://localhost:5173`
   - **Authorized redirect URIs**: `http://localhost:3000/api/v1/auth/google/callback`
   ```env
   GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=your-client-secret
   GOOGLE_CALLBACK_URL=http://localhost:3000/api/v1/auth/google/callback
   ```
3. Apply Prisma migrations:
   ```bash
   pnpm --filter @repix/api exec prisma migrate deploy
   ```

## 2. Run Locally

```bash
pnpm dev
```

- Web SPA: `http://localhost:5173/login`
- Backend API & OpenAPI Docs: `http://localhost:3000/api/docs`

## 3. End-to-End Verification Scenarios

1. **New Owner Flow**: Visit `http://localhost:5173/login` → click **Continue with Google** → approve consent → land on `/onboarding/workspace` → create business workspace → land on `/app` as `Owner`.
2. **Returning Member Flow**: Sign out → click **Continue with Google** again → land directly on `/app` with active workspace restored.
3. **Automated Quality & Security Gate**:
   ```bash
   pnpm check
   ```
   Verifies Prettier, `oxlint --type-aware --deny-warnings`, TypeScript strict checks, Vitest unit & UI tests, Supertest E2E tests (PKCE + state validation, account linking, unverified-email rejection, cross-tenant `403` negative tests, URL query log redaction), and production builds.
