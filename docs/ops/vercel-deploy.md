# Deploying Repix with Vercel (`@repix/web`) + Persistent API (`@repix/api`)

## Architecture Split (Why API Needs a Persistent Container)

- **`@repix/web` → Vercel (Global Edge CDN):** Serves the React 19 SPA, `/privacy`, `/terms`, `/embed/copilot`, and `/copilot-widget.v1.js`. Configured automatically via [`apps/web/vercel.json`](../../apps/web/vercel.json).
- **`@repix/api` → Persistent Docker Host (Railway / Render / Fly.io / VPS):** Repix's NestJS backend runs **BullMQ background workers** (async WhatsApp & Messenger webhook ingestion) and **long-lived SSE streams** (Unified Inbox & Copilot). Serverless functions cannot keep BullMQ workers or persistent SSE streams alive, so deploy [`apps/api/Dockerfile`](../../apps/api/Dockerfile) alongside managed PostgreSQL 17 and Redis 8.

---

## Step 1: Deploy `@repix/api` (Railway / Render / Fly.io)

1. Provision **PostgreSQL 17** and **Redis 8**.
2. Create a Docker service pointing to this repository with Dockerfile path `apps/api/Dockerfile` and target `runner` (plus a pre-deploy migration command `pnpm --filter @repix/api prisma:deploy`, or build target `migrator`).
3. Configure required environment variables:
   - `NODE_ENV=production`
   - `PORT=3000`
   - `TRUST_PROXY=true` (so Express reads real client IPs behind the platform proxy)
   - `DATABASE_URL` and `REDIS_URL`
   - `OAUTH_STATE_SECRET` (≥ 32 chars) & `CREDENTIALS_ENCRYPTION_KEY` (32-byte base64)
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL=https://<api-domain>/api/v1/auth/google/callback`
   - `WEB_APP_URL=https://<vercel-domain>`
   - `CORS_ORIGINS=https://<vercel-domain>`
   - **Session Cookie Mode (pick one):**
     - **Different domains** (e.g. `repix.vercel.app` + `repix-api.up.railway.app`):
       ```bash
       SESSION_COOKIE_SAME_SITE=none
       SESSION_COOKIE_DOMAIN=
       ```
     - **Shared custom domain (Recommended)** (e.g. `app.repix.ai` on Vercel + `api.repix.ai` on Railway):
       ```bash
       SESSION_COOKIE_SAME_SITE=lax
       SESSION_COOKIE_DOMAIN=.repix.ai
       ```
   - Optional integrations: `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`, `AI_GEMINI_API_KEY` (or OpenAI/Anthropic), `RESEND_API_KEY`, `MAIL_FROM`, and `SENTRY_DSN`.
4. Verify readiness:
   ```bash
   curl -fsS https://<api-domain>/api/v1/health/ready
   ```

---

## Step 2: Deploy `@repix/web` on Vercel

1. Import the GitHub repository (`ahmedkhairy711/repix`) into Vercel.
2. Set **Root Directory** to `apps/web`.
3. Vercel automatically picks up `apps/web/vercel.json` (monorepo `installCommand`, `buildCommand`, SPA `rewrites`, and embed-safe `headers`).
4. Add one Environment Variable in Vercel Project Settings:
   ```bash
   VITE_API_BASE_URL=https://<api-domain>
   ```
   _(Do not include `/api/v1` or a trailing slash — the client appends `/api/v1/...` automatically.)_
5. Deploy!

---

## Step 3: Post-Deploy Verification

1. Open `https://<vercel-domain>/login` — confirm Privacy Policy (`/privacy`) & Terms (`/terms`) render and hard-refresh cleanly without 404.
2. Sign in with Google — verify redirect returns to `/app` or `/onboarding/workspace` with an active session cookie.
3. Verify embeddable widget script is reachable:
   ```bash
   curl -fsSI https://<vercel-domain>/copilot-widget.v1.js
   ```
4. Configure Google Cloud Console Authorized Redirect URI (`https://<api-domain>/api/v1/auth/google/callback`) and Meta Webhook URLs (`https://<api-domain>/api/v1/webhooks/whatsapp` and `/messenger`).
