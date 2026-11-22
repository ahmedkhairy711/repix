# Implementation Plan: 040 — AI Model Tiers, Managed Profiles, and Automatic Failover

## Architecture & Module Decomposition

1. **`packages/contracts/src/ai.ts`**:
   - Define `AiModelTier` (`free`, `standard`, `pro`), `AiManagedProfileId` (`free_fast`, `free_ultra_fast`, `pro_balanced`, `pro_reasoning`), and `AiManagedProfileDto`.
   - Annotate `AI_MODEL_CATALOG` entries with `tier`.
   - Add `managedProfiles: AiManagedProfileDto[]` to `AiCatalogDto`.

2. **`apps/api/src/config/env.validation.ts` & `.env.example`**:
   - Add optional `AI_FALLBACK_PROVIDER` (`AiProviderId | ''`) and `AI_FALLBACK_MODEL` (`string`).
   - Validate that if `AI_FALLBACK_PROVIDER` is set, `AI_FALLBACK_MODEL` is a valid model for that provider.

3. **`apps/api/src/modules/ai/ai-managed-profiles.ts` (New pure domain builder)**:
   - Pure helper `buildManagedProfiles(availability)` that returns the ordered list of `AiManagedProfileDto` items with `available` and `recommended` computed from configured platform providers.
   - Pure helper `buildManagedFallbackCandidates(primary, envConfig)` that builds the deduplicated failover chain for `AiConfigMode.Managed`:
     - Groq fast sibling (`openai/gpt-oss-120b` → `openai/gpt-oss-20b`),
     - Explicit env fallback (`AI_FALLBACK_PROVIDER` + `AI_FALLBACK_MODEL`),
     - Other configured managed providers (`gemini-3.5-flash-lite`, `gpt-4.1-mini`, `claude-haiku-4-5`).
   - Pure predicate `shouldAttemptFailover(outcome, sameProvider)` returning `true` for `rate_limited`, `timeout`, `provider_error`, and (only when switching provider) `auth_error`.

4. **`apps/api/src/modules/ai/ai-config.service.ts` & `ai-execution.service.ts`**:
   - Expose `getCatalog()` with `managedProfiles` computed from configured platform env keys.
   - Expose `resolveManagedFallbackCandidates(primary)` on `AiConfigService`.
   - Update `AiExecutionService.generate()` and `AiExecutionService.stream()` to iterate through `[primary, ...fallbacks]` when `mode === AiConfigMode.Managed`, stopping immediately once a candidate succeeds or emits stream output, and never failing over on `ByoKey` or `QuotaExceeded`.

5. **`apps/web/src/features/ai-settings/`**:
   - New presentational component `managed-profile-selector.tsx` rendering the 2×2 bilingual AI Profile Cards with `aria-pressed`, tier/price badges, and disabled state for unavailable profiles.
   - Update `ai-settings-page.tsx`, `use-ai-settings.ts`, and `apps/web/src/lib/i18n/domains/ai-settings.ts` to render `ManagedProfileSelector` in `Repix Managed` mode while keeping full manual controls in `BYO-Key` mode.
   - Keep every modified and new file well below the 420-line ceiling (`max-lines` rule).

## Verification Strategy

- Unit tests:
  - `apps/api/src/modules/ai/ai-managed-profiles.spec.ts` (profile availability + fallback chain ordering & deduplication + failover predicate).
  - `apps/api/src/modules/ai/ai-execution.service.spec.ts` (rate-limit failover, stream pre-token failover, no failover after delta, no failover for BYO-Key or QuotaExceeded).
  - `apps/web/src/features/ai-settings/ai-settings-page.test.tsx` (Managed profile cards selection, disabled unavailable profiles, BYO-Key presets still working).
- Full workspace CI check: `pnpm --filter @repix/contracts build && pnpm format && pnpm lint && pnpm typecheck && pnpm test && pnpm build` + API E2E suite on `repix_test`.
