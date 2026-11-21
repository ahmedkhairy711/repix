# Feature Specification: Aiven SSL & Render Free-Tier Blueprint Deployment (032)

**Feature Branch**: `feat/aiven-render-free-deploy` (032-aiven-render-free-deploy)  
**Created**: 2026-11-21  
**Status**: In Progress

## Overview

Enable a 100% free starter stack (`Vercel Free` + `Render Free` + `Aiven Free PostgreSQL & Valkey` + `Resend Free`) with zero-change upgradeability to paid plans:

1. **Aiven Custom CA Certificate Support (`DATABASE_CA_CERT`):** Accept Aiven's `ca.pem` as multiline PEM, single-line `\n`-escaped PEM, or base64-encoded PEM. Configure `pg.Pool` (`PrismaService`) with verified TLS (`rejectUnauthorized: true`) while stripping conflicting `sslmode` query params, and export `NODE_EXTRA_CA_CERTS` in the container entrypoint so both `prisma migrate deploy` and `ioredis` (`rediss://`) verify Aiven TLS cleanly.
2. **Optional Boot-Time Migrations for Render Free (`RUN_MIGRATIONS_ON_BOOT=true`):** Since Render's Free plan does not provide pre-deploy hooks or background workers, support running `prisma migrate deploy` inside `apps/api/docker-entrypoint.sh` before `exec node dist/main.js`.
3. **1-Click Render Blueprint (`render.yaml`) & Free-Tier Deployment Guide (`docs/ops/free-tier-deploy.md`).**
