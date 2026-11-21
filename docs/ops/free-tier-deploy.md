# \$0 Free Starter Stack Guide: Vercel + Render + Aiven + Resend

Run the entire Repix platform for **\$0/month** during initial testing & demos, with a 1-click upgrade to **\$7/month Always-On** (Render Starter) when connecting live paying customers' WhatsApp/Messenger webhooks.

| Layer                          | Provider   | Plan                 | Notes                                                                            |
| :----------------------------- | :--------- | :------------------- | :------------------------------------------------------------------------------- |
| Web Dashboard + Copilot Widget | **Vercel** | Free (Hobby)         | Already live at `https://repix-web.vercel.app`                                   |
| Backend API + BullMQ Workers   | **Render** | Free → Starter (\$7) | Uses [`render.yaml`](../../render.yaml) + `apps/api/Dockerfile` (`frankfurt`)    |
| PostgreSQL 17                  | **Aiven**  | Free                 | Always-On, 5 GB storage, `frankfurt` region                                      |
| Redis / Valkey (BullMQ)        | **Aiven**  | Free                 | Always-On, `rediss://`, `frankfurt` region (set eviction policy to `noeviction`) |
| Transactional Email            | **Resend** | Free                 | 3,000 emails/mo (`100/day`)                                                      |

---

## Step 1: Create Aiven Free PostgreSQL + Valkey (5 min)

1. Sign up at [console.aiven.io](https://console.aiven.io) (no credit card required for Free plan).
2. Create **PostgreSQL** service → Plan: **Free** → Cloud/Region: **AWS / DigitalOcean `eu-central-1` (Frankfurt)**.
   - Copy **Service URI** (`postgres://avnadmin:...@...aivencloud.com:.../defaultdb?sslmode=require`) → this is your `DATABASE_URL`.
   - Click **Download CA Certificate (`ca.pem`)** and base64-encode it into a single clean line for Render:
     ```bash
     base64 -i ca.pem | tr -d '\n'
     ```
     Paste the single-line output into `DATABASE_CA_CERT` (Repix automatically verifies TLS with Aiven's CA for Prisma migrations, `pg`, and `ioredis`).
3. Create **Valkey (Redis-compatible)** service → Plan: **Free** → same **Frankfurt** region.
   - Copy **Service URI** (`rediss://default:...@...aivencloud.com:...`) → this is your `REDIS_URL`.
   - In Aiven Valkey **Advanced configuration**, set `valkey_maxmemory_policy` to **`noeviction`** (recommended for BullMQ).

---

## Step 2: Generate Encryption Key & Google OAuth + Resend (5 min)

1. Generate your 32-byte AES-256-GCM key locally:
   ```bash
   openssl rand -base64 32
   ```
   Save this as `CREDENTIALS_ENCRYPTION_KEY` (never rotate without re-encrypting stored channel secrets).
2. **Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Client ID (Web Application):**
   - Authorized JavaScript origins: `https://repix-web.vercel.app`
   - Authorized redirect URI: `https://<your-render-service>.onrender.com/api/v1/auth/google/callback`
   - OAuth Consent Screen Privacy URL: `https://repix-web.vercel.app/privacy`
   - OAuth Consent Screen Terms URL: `https://repix-web.vercel.app/terms`
3. **Resend ([resend.com](https://resend.com)):**
   - Create an API key (`re_...`) → set `RESEND_API_KEY`.
   - For personal testing, `MAIL_FROM=Repix <onboarding@resend.dev>` delivers to your own Resend email. For team invitations to external emails, verify your domain in Resend and set `MAIL_FROM=Repix <no-reply@yourdomain.com>`.

---

## Step 3: Deploy `@repix/api` on Render via Blueprint (5 min)

1. In [dashboard.render.com](https://dashboard.render.com), click **New + → Blueprint** and select `ahmedkhairy711/repix`.
2. Render automatically reads [`render.yaml`](../../render.yaml) (`plan: free`, `region: frankfurt`, `RUN_MIGRATIONS_ON_BOOT=true`, `SESSION_COOKIE_SAME_SITE=none`, `TRUST_PROXY=true`).
3. Fill in the prompted `sync: false` secrets:
   - `DATABASE_URL` (Aiven Postgres URI)
   - `DATABASE_CA_CERT` (base64 of Aiven `ca.pem`)
   - `REDIS_URL` (Aiven Valkey `rediss://...` URI)
   - `CREDENTIALS_ENCRYPTION_KEY` (from Step 2)
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL=https://<your-render-service>.onrender.com/api/v1/auth/google/callback`
   - `AI_GEMINI_API_KEY` (optional: `RESEND_API_KEY`, `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`, `SENTRY_DSN`)
4. Deploy and verify readiness:
   ```bash
   curl -fsS https://<your-render-service>.onrender.com/api/v1/health/ready
   ```
   Expected: `{"status":"ok","checks":{"database":"ok","redis":"ok"},...}`

---

## Step 4: Connect Vercel (`repix-web`) to Render API (1 min)

Set `VITE_API_BASE_URL=https://<your-render-service>.onrender.com` on Vercel project `repix-web` and trigger a production redeploy (can be done directly via Antigravity's Vercel MCP!).

---

## Upgrading from Free to Production Pilot (\$7/mo, Zero Code Changes)

> **Important Free-Tier Caveat:** Render Free spins down after 15 minutes of inactivity (~40s cold start). That works great for testing and demos, **but Meta WhatsApp/Messenger webhooks time out if the API is asleep**. When onboarding your first real pilot customer, simply switch `repix-api` in Render from **Free** → **Starter (\$7/month)** for 24/7 Always-On uptime with zero code or database changes.
