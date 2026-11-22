# Tasks: 040 — AI Model Tiers, Managed Profiles, and Automatic Failover

- [x] **T001 [Contracts]** Add `AiModelTier`, `AiManagedProfileId`, `AiManagedProfileDto`, model `tier` annotations, and `managedProfiles` to `AiCatalogDto` in `packages/contracts/src/ai.ts`.
- [x] **T002 [API Env]** Add optional `AI_FALLBACK_PROVIDER` and `AI_FALLBACK_MODEL` to `apps/api/src/config/env.validation.ts` and `apps/api/.env.example`.
- [x] **T003 [API Domain]** Create `apps/api/src/modules/ai/ai-managed-profiles.ts` and unit tests `ai-managed-profiles.spec.ts` for managed profile catalog + failover chain resolution.
- [x] **T004 [API Services]** Wire `managedProfiles` & `resolveManagedFallbackCandidates()` into `ai-config.service.ts` and automatic managed failover into `ai-execution.service.ts` + expand `ai-execution.service.spec.ts`.
- [x] **T005 [Web UI & i18n]** Add EN/AR copy in `apps/web/src/lib/i18n/domains/ai-settings.ts`, create `managed-profile-selector.tsx`, wire it into `ai-settings-page.tsx` and `use-ai-settings.ts`, and update `ai-settings-page.test.tsx`.
- [x] **T006 [Verify & Ship]** Run full workspace checks (`contracts build`, `format`, `lint`, `typecheck`, `test`, `test:e2e`, `build`), open PR, verify CI, and merge to `main`.
