#!/bin/sh
set -eu

# Materialize optional managed DB CA certificate (e.g. Aiven ca.pem) so
# `prisma migrate deploy`, `pg`, and `ioredis` all verify TLS against it.
if [ -n "${DATABASE_CA_CERT:-}" ]; then
  node -e '
    const fs = require("node:fs");
    const raw = (process.env.DATABASE_CA_CERT || "").trim();
    const unescaped = raw.replace(/\\n/g, "\n");
    const pem = unescaped.includes("BEGIN CERTIFICATE")
      ? unescaped
      : Buffer.from(raw.replace(/\s+/g, ""), "base64").toString("utf8");
    fs.writeFileSync("/tmp/repix-ca.pem", pem, { mode: 0o600 });
  '
  export NODE_EXTRA_CA_CERTS="/tmp/repix-ca.pem"
fi

# Opt-in boot migrations for single-service hosts without pre-deploy hooks (e.g. Render Free).
if [ "${RUN_MIGRATIONS_ON_BOOT:-false}" = "true" ]; then
  echo "[repix-api] Running Prisma database migrations..."
  prisma migrate deploy
fi

exec "$@"
