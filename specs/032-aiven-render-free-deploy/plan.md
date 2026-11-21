# Implementation Plan: Aiven SSL & Render Free-Tier Blueprint (032)

1. Create pure helper `apps/api/src/common/prisma/prisma-ssl.util.ts` (`decodeDatabaseCaCert`, `buildPgPoolConfig`) + unit tests (`prisma-ssl.util.spec.ts`).
2. Add optional `DATABASE_CA_CERT` to `env.validation.ts` (validated as PEM when non-empty) and wire into `PrismaService`.
3. Add `apps/api/docker-entrypoint.sh` handling `DATABASE_CA_CERT` → `NODE_EXTRA_CA_CERTS` and `RUN_MIGRATIONS_ON_BOOT=true` → `prisma migrate deploy`.
4. Update `apps/api/Dockerfile` to include `prisma@7.10.1` CLI and `docker-entrypoint.sh`.
5. Add `render.yaml` Blueprint (pre-wired to `https://repix-web.vercel.app`) and `docs/ops/free-tier-deploy.md`.
