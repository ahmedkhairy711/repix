# Quickstart

1. `pnpm infra:up`, then `pnpm --filter @repix/api prisma:deploy`.
2. Run API and web, then open `/app/settings/business` as an Owner.
3. Save the profile and hours; confirm the overview checklist updates.
4. Open the same page as an Agent; confirm it is read-only.
5. Run e2e against a disposable database: `DATABASE_URL=postgresql://repix:repix@localhost:5433/repix_test pnpm test:e2e`. The suites delete all rows in their database.
