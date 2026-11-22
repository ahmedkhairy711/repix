# Tasks: 039 — Hybrid Deterministic Solver & Open-Source AI Provider

- [x] T001: Write spec, plan, and tasks under `specs/039-hybrid-solver-and-open-source-ai/`.
- [x] T002: Update `apps/api/prisma/schema.prisma`, generate & apply migration on dev + test DBs, regenerate Prisma client.
- [x] T003: Update `packages/contracts/src/ai.ts` with `openai_compatible`, `baseUrl`, open-source presets, and build `@repix/contracts`.
- [x] T004: Update `env.validation.ts`, `ai-settings.dto.ts`, `ai-config.service.ts` (with SSRF `baseUrl` check), `ai-provider.port.ts`, `ai-provider.factory.ts`, `vercel-ai.adapter.ts`, `ai-execution.service.ts`.
- [x] T005: Implement `deterministic-knowledge-solver.ts` + unit tests and wire Tier 0 fast-path into `workspace-knowledge-chat.service.ts` + specs.
- [x] T006: Update `apps/web` AI Settings UI (`ai-settings-page.tsx`, `use-ai-settings.ts`, `ai-settings.ts` i18n, tests) with Open-Source presets, Base URL, and custom Model ID.
- [x] T007: Surface `Instant Solver · 0 tokens` badge in `assistant-page.tsx` + `assistant-stream-helpers.ts` + tests.
- [x] T008: Run full verification (`format`, `lint`, `typecheck`, `test`, `test:e2e`, `build`), open PR, wait for CI, and merge.
