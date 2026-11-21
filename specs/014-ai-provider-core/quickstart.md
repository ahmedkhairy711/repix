# Quickstart Validation Guide: AI Provider Core (`014-ai-provider-core`)

## Prerequisites

1. Local infrastructure running: `pnpm infra:up` (PostgreSQL 17 on `:5433` + Redis 8 on `:6379`).
2. Dependencies installed and Prisma migrations applied:
   ```bash
   pnpm install
   pnpm --filter @repix/api prisma:migrate
   ```
3. Optional (only for live vendor verification & live eval): set at least one key in `apps/api/.env`:
   `AI_GEMINI_API_KEY=...` (or `AI_OPENAI_API_KEY` / `AI_ANTHROPIC_API_KEY`).

## Validation Scenarios

### 1. Automated Unit, Contract, Eval & E2E Verification (Offline / Zero Cost)

Run the full CI verification gate against the disposable test database:

```bash
pnpm --filter @repix/api test
DATABASE_URL=postgresql://repix:repix@localhost:5433/repix_test?schema=public pnpm --filter @repix/api test:e2e -- test/ai-provider.e2e-spec.ts
pnpm --filter @repix/web test
```

Expected outcomes:

- Provider adapter normalization tests pass for `gemini`, `openai`, and `anthropic`.
- Cross-tenant negative tests confirm Workspace A cannot read, edit, test, or view usage of Workspace B.
- Agent RBAC tests confirm Agents receive read-only config (`hasApiKey: false`, `apiKeyHint: null`) and get `403 INSUFFICIENT_ROLE` on `PATCH /ai/config` and `POST /ai/config/test-connection`.
- Quota enforcement tests confirm requests at 100% monthly token usage fail with `AI_QUOTA_EXCEEDED` **before** invoking the provider adapter.
- Secret redaction tests confirm zero raw API keys appear in HTTP responses, audit rows, or Pino logs.
- Deterministic Arabic/English tool-calling eval suite (16 scenarios) completes in `< 5s` with 100% harness pass.

### 2. Interactive UI Walkthrough (Arabic RTL & English LTR)

1. Start API and Web: `pnpm dev`.
2. Sign in as a workspace **Owner** and open `/app/settings/ai`.
3. Verify default **Repix Managed** state, model catalog dropdown, and zero current-month usage.
4. Switch to **Bring Your Own Key**, select a provider + matching model, enter an API key, click **Test Connection**, and save.
5. Reload the page and confirm only the last-4 masked hint is displayed (never the full key).
6. Switch back to **Repix Managed** via the confirmation dialog and confirm the key hint disappears.
7. Toggle language between Arabic (`RTL`) and English (`LTR`) and verify layout, keyboard navigation, and textual status badges (`ok`, `warning`, `exceeded`).
8. Sign in as an **Agent** and confirm `/app/settings/ai` renders read-only without key hints or mutation buttons.

### 3. Optional Live Arabic/English Tool-Calling Benchmark

```bash
AI_EVAL_PROVIDER=gemini AI_EVAL_MODEL=gemini-2.5-flash pnpm --filter @repix/api ai:eval
```

Expected outcome: prints per-category accuracy (tool selection, argument extraction, missing-field clarification, prompt-injection resistance), average latency, and estimated USD cost.
