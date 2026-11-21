# Implementation Plan: Production Docker Deployment & Readiness Probes (028)

## Design Decisions

1. **Readiness Probe Separation**:
   - Keep `GET /api/v1/health` as a fast process-only liveness probe (zero I/O).
   - Add `GET /api/v1/health/ready` using `HealthService` to verify PostgreSQL (`prisma.$queryRaw\`SELECT 1\``) and Redis (`ioredis` ping with lazy connect + immediate disconnect) bounded by a 2s timeout.
2. **SSE-Safe & Embed-Safe Nginx**:
   - Reverse-proxy `/api/` to `api:3000` with `proxy_buffering off`, `proxy_http_version 1.1`, `Connection ""`, and long read timeout so SSE connections stay alive without nginx buffering chunks.
   - Do not set restrictive `X-Frame-Options: DENY` on `/embed/copilot`, because customer CRMs embed it inside an `<iframe>` governed by tenant `allowedOrigins` checks.
3. **Zero Hardcoded Secrets in Compose**:
   - `docker-compose.prod.yml` uses `${VAR:?message}` syntax for all mandatory secrets so operators cannot accidentally boot production with dev defaults.
