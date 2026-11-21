# Data Model: AI Provider Core & Workspace AI Settings (`014-ai-provider-core`)

## Enums

```prisma
enum AiProviderId {
  gemini
  openai
  anthropic

  @@map("ai_provider_id")
}

enum AiConfigMode {
  managed
  byo_key

  @@map("ai_config_mode")
}

enum AiFeatureSource {
  copilot
  messaging
  connection_test
  eval

  @@map("ai_feature_source")
}

enum AiUsageOutcome {
  success
  auth_error
  rate_limited
  quota_exceeded
  timeout
  invalid_request
  provider_not_configured
  provider_error

  @@map("ai_usage_outcome")
}
```

## Entities

### 1. `TenantAiConfig` (`tenant_ai_configs`)

One optional configuration row per workspace. If absent, the service materializes the effective default (`mode: 'managed'`, default platform provider/model, `monthlyTokenLimit: 500_000`, `version: 0`) on read and inserts on first write.

| Column              | Prisma Type                                        | Constraints & Notes                                                                                                                                    |
| :------------------ | :------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                | `String @id @default(cuid())`                      | Primary key                                                                                                                                            |
| `tenantId`          | `String @unique @map("tenant_id")`                 | FK → `tenants(id)` (`onDelete: Cascade`); enforces 1:1 per workspace                                                                                   |
| `mode`              | `AiConfigMode @default(managed)`                   | `'managed'` or `'byo_key'`                                                                                                                             |
| `provider`          | `AiProviderId`                                     | Must match `model` in `AI_MODEL_CATALOG`                                                                                                               |
| `model`             | `String`                                           | Max 80 chars; validated against `AI_MODEL_CATALOG`                                                                                                     |
| `encryptedApiKey`   | `String? @map("encrypted_api_key")`                | Sealed via `SecretBox` (`AES-256-GCM`, AAD = `tenant:<tenantId>:ai-config`). Required when `mode = 'byo_key'`, MUST be `NULL` when `mode = 'managed'`. |
| `apiKeyHint`        | `String? @map("api_key_hint")`                     | Last 4 characters only (`<= 4` chars). `NULL` when `mode = 'managed'`. Never returned to `agent` role.                                                 |
| `monthlyTokenLimit` | `Int @map("monthly_token_limit") @default(500000)` | Integer > 0; max `5_000_000` for `managed`, `50_000_000` for `byo_key`.                                                                                |
| `version`           | `Int @default(1)`                                  | Optimistic concurrency counter; incremented on every update.                                                                                           |
| `updatedByUserId`   | `String? @map("updated_by_user_id")`               | FK → `users(id)` (`onDelete: SetNull`)                                                                                                                 |
| `createdAt`         | `DateTime @default(now()) @map("created_at")`      | UTC timestamp                                                                                                                                          |
| `updatedAt`         | `DateTime @updatedAt @map("updated_at")`           | UTC timestamp                                                                                                                                          |

**Database Check Constraints (added in migration SQL):**

- `chk_tenant_ai_configs_limit_positive`: `monthly_token_limit > 0`
- `chk_tenant_ai_configs_byo_key_consistency`: `(mode = 'byo_key' AND encrypted_api_key IS NOT NULL) OR (mode = 'managed' AND encrypted_api_key IS NULL AND api_key_hint IS NULL)`

**State Transitions:**

- `none` → `managed` (version `0 → 1`): saves provider/model/limit; `encryptedApiKey = null`.
- `none` → `byo_key` (version `0 → 1`): requires `apiKey`; encrypts and saves `apiKeyHint`.
- `managed` → `byo_key`: requires `apiKey`; encrypts and saves `apiKeyHint`; audits `ai_config.key_rotated` + `ai_config.updated`.
- `byo_key` → `byo_key`:
  - without `apiKey`: preserves existing `encryptedApiKey` and `apiKeyHint`; updates model/provider (note: changing `provider` in `byo_key` mode requires supplying a new `apiKey` for the new vendor!).
  - with `apiKey`: re-encrypts new key and updates `apiKeyHint`; audits `ai_config.key_rotated`.
- `byo_key` → `managed`: permanently sets `encryptedApiKey = null` and `apiKeyHint = null`; audits `ai_config.key_removed` + `ai_config.updated`.

---

### 2. `AiUsageEvent` (`ai_usage_events`)

Append-only telemetry table recording every AI execution across all Repix features.

| Column                  | Prisma Type                                        | Constraints & Notes                                                 |
| :---------------------- | :------------------------------------------------- | :------------------------------------------------------------------ |
| `id`                    | `String @id @default(cuid())`                      | Primary key                                                         |
| `tenantId`              | `String @map("tenant_id")`                         | FK → `tenants(id)` (`onDelete: Cascade`)                            |
| `featureSource`         | `AiFeatureSource @map("feature_source")`           | `'copilot'`, `'messaging'`, `'connection_test'`, `'eval'`           |
| `mode`                  | `AiConfigMode`                                     | `'managed'` or `'byo_key'`                                          |
| `provider`              | `AiProviderId`                                     | Provider invoked                                                    |
| `model`                 | `String`                                           | Model identifier invoked                                            |
| `promptTokens`          | `Int @default(0) @map("prompt_tokens")`            | `>= 0`                                                              |
| `completionTokens`      | `Int @default(0) @map("completion_tokens")`        | `>= 0`                                                              |
| `totalTokens`           | `Int @default(0) @map("total_tokens")`             | `>= 0`                                                              |
| `estimatedCostMicroUsd` | `Int @default(0) @map("estimated_cost_micro_usd")` | `>= 0` (`1 USD = 1_000_000` micro-USD)                              |
| `latencyMs`             | `Int @default(0) @map("latency_ms")`               | `>= 0`                                                              |
| `outcome`               | `AiUsageOutcome`                                   | Normalized result status                                            |
| `errorCode`             | `String? @map("error_code")`                       | Optional normalized error code (never raw vendor payload or secret) |
| `actorUserId`           | `String? @map("actor_user_id")`                    | Optional FK → `users(id)` (`onDelete: SetNull`)                     |
| `requestId`             | `String? @map("request_id")`                       | Request correlation ID from Pino                                    |
| `createdAt`             | `DateTime @default(now()) @map("created_at")`      | UTC timestamp                                                       |

**Indexes & Check Constraints:**

- `@@index([tenantId, createdAt])` — fast monthly quota & summary aggregation per workspace.
- `@@index([tenantId, featureSource, createdAt])` — fast breakdown by feature source.
- Check constraints: `prompt_tokens >= 0 AND completion_tokens >= 0 AND total_tokens >= 0 AND estimated_cost_micro_usd >= 0 AND latency_ms >= 0`.

## New Audit Actions (`apps/api/src/modules/audit/audit.service.ts`)

- `ai_config.updated`
- `ai_config.key_rotated`
- `ai_config.key_removed`
- `ai_config.connection_tested`
