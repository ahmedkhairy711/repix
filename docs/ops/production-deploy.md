# Repix Production Deployment Runbook

Repix deploys as a split-ready modular monolith: `@repix/api` (NestJS + Prisma + BullMQ), `@repix/web` (Nginx serving the React SPA and `/copilot-widget.v1.js`), PostgreSQL 17, and Redis 8.

## 1. Required Secrets & Environment Variables (`.env.prod`)

Never commit `.env.prod` to Git. Generate secrets with OpenSSL:

```bash
openssl rand -hex 32     # OAUTH_STATE_SECRET & META_WEBHOOK_VERIFY_TOKEN
openssl rand -base64 32  # CREDENTIALS_ENCRYPTION_KEY (exact 32 bytes, keep outside DB)
```

Minimum required variables for `NODE_ENV=production`:

- `POSTGRES_PASSWORD`
- `WEB_APP_URL` (e.g. `https://app.repix.ai`)
- `CORS_ORIGINS` (e.g. `https://app.repix.ai`)
- `OAUTH_STATE_SECRET` (≥ 32 chars)
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`
- `CREDENTIALS_ENCRYPTION_KEY` (base64-encoded 32-byte AES-256-GCM key)

Recommended integrations:

- **Meta Channels:** `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`, `META_GRAPH_API_VERSION=v25.0`
- **Managed AI:** At least one of `AI_GEMINI_API_KEY`, `AI_OPENAI_API_KEY`, `AI_ANTHROPIC_API_KEY` (tenants may also supply encrypted BYO keys)
- **Transactional Mail:** `RESEND_API_KEY`, `MAIL_FROM="Repix <no-reply@yourdomain.com>"`

## 2. Build, Migrate & Launch

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```

Startup sequence enforced by Compose:

1. `postgres` and `redis` reach `healthy` state.
2. `api-migrate` executes `prisma migrate deploy` and exits `0`.
3. `api` starts on internal port `3000` and passes `GET /api/v1/health/ready` (verifies both PostgreSQL and Redis).
4. `web` (Nginx) starts serving the SPA, `/copilot-widget.v1.js`, and reverse-proxying `/api/` with SSE buffering disabled.

## 3. Post-Deploy Verification

```bash
curl -fsS https://app.repix.ai/api/v1/health
curl -fsS https://app.repix.ai/api/v1/health/ready
curl -fsSI https://app.repix.ai/copilot-widget.v1.js
```

## 4. TLS Termination & Reverse Proxy Notes

Place Caddy, Traefik, Cloudflare Tunnel, or a managed Load Balancer in front of `web:80` for HTTPS termination. Ensure your edge proxy preserves `X-Forwarded-Proto: https` and disables response buffering on `/api/v1/workspaces/*/conversations/events` and `/api/v1/workspaces/*/copilot/sessions/*/messages` so SSE streams deliver events immediately.
