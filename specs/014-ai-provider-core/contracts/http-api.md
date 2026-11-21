# HTTP API & Internal Service Contract: AI Provider Core (`014-ai-provider-core`)

All HTTP routes live under `/api/v1/workspaces/:workspaceId/ai`, require an authenticated session (`SessionAuthGuard`), workspace membership (`WorkspaceMembershipGuard`), and the role listed below. All mutating routes (`PATCH`, `POST`) require the CSRF header (`CsrfHeaderGuard`). Shared DTOs and constants live in `packages/contracts/src/ai.ts`.

## 1. HTTP Endpoints

| Method  | Path                         | Roles               | Rate Limit               | Purpose                                                                                |
| :------ | :--------------------------- | :------------------ | :----------------------- | :------------------------------------------------------------------------------------- |
| `GET`   | `/ai/catalog`                | Owner, Admin, Agent | Default                  | Return supported providers, vetted models, pricing rates, and quota bounds             |
| `GET`   | `/ai/config`                 | Owner, Admin, Agent | Default                  | Read effective workspace AI configuration (Agents receive masked/redacted status view) |
| `PATCH` | `/ai/config`                 | Owner, Admin        | Default                  | Update mode, provider, model, monthly token limit, and/or rotate/remove BYO-Key        |
| `POST`  | `/ai/config/test-connection` | Owner, Admin        | 10 req/min per workspace | Verify saved or draft provider credentials and measure latency                         |
| `GET`   | `/ai/usage`                  | Owner, Admin, Agent | Default                  | Read current or specified UTC month (`?month=YYYY-MM`) usage & cost summary            |

---

### `GET /api/v1/workspaces/:workspaceId/ai/catalog`

Returns `200 AiCatalogDto`:

```ts
export interface AiModelCatalogEntryDto {
  provider: AiProviderId;
  model: string;
  displayName: string;
  supportsToolCalling: boolean;
  supportsStreaming: boolean;
  inputUsdPerMillion: number;
  outputUsdPerMillion: number;
}

export interface AiCatalogDto {
  defaultProvider: AiProviderId;
  defaultModel: string;
  defaultMonthlyTokenLimit: number;
  managedMaxMonthlyTokenLimit: number;
  byoMaxMonthlyTokenLimit: number;
  models: AiModelCatalogEntryDto[];
}
```

---

### `GET /api/v1/workspaces/:workspaceId/ai/config`

Returns `200 WorkspaceAiConfigDto`:

```ts
export interface WorkspaceAiConfigDto {
  mode: AiConfigMode; // 'managed' | 'byo_key'
  provider: AiProviderId; // 'gemini' | 'openai' | 'anthropic'
  model: string;
  hasApiKey: boolean; // always false for Agents
  apiKeyHint: string | null; // last 4 chars for Owner/Admin when byo_key; always null for Agents
  monthlyTokenLimit: number;
  version: number; // 0 when no custom row exists yet
  updatedByName: string | null;
  updatedAt: string | null;
}
```

---

### `PATCH /api/v1/workspaces/:workspaceId/ai/config`

Request body `UpdateWorkspaceAiConfigInput`:

```ts
export interface UpdateWorkspaceAiConfigInput {
  mode: AiConfigMode;
  provider: AiProviderId;
  model: string;
  /** Required when switching to byo_key without an existing key, or when switching provider in byo_key mode. Omit to preserve existing key on same provider. */
  apiKey?: string;
  monthlyTokenLimit: number;
  expectedVersion: number;
}
```

Validation rules:

- `model` MUST exist in `AI_MODEL_CATALOG` and belong to `provider` (`400 AI_MODEL_PROVIDER_MISMATCH`).
- When `mode === 'byo_key'`:
  - If no encrypted key exists yet OR `provider` changed from the saved provider, `apiKey` MUST be provided (`400 AI_API_KEY_REQUIRED`).
  - When provided, trimmed `apiKey` length MUST be `10..512` chars and non-whitespace (`400 VALIDATION_ERROR`).
- When `mode === 'managed'`:
  - Any existing encrypted key and hint are permanently cleared (`null`).
  - `monthlyTokenLimit` MUST be an integer in `1..5_000_000`.
- When `mode === 'byo_key'`:
  - `monthlyTokenLimit` MUST be an integer in `1..50_000_000`.
- `expectedVersion` MUST match current row version (`0` if not yet persisted), else `409 AI_CONFIG_VERSION_CONFLICT`.

Returns `200 WorkspaceAiConfigDto`.

---

### `POST /api/v1/workspaces/:workspaceId/ai/config/test-connection`

Request body `TestAiConnectionInput` (all fields optional; when omitted, tests the saved workspace configuration):

```ts
export interface TestAiConnectionInput {
  mode?: AiConfigMode;
  provider?: AiProviderId;
  model?: string;
  /** Optional draft API key to test before saving. Never persisted or logged. */
  apiKey?: string;
}
```

Returns `200 AiConnectionTestResultDto`:

```ts
export interface AiConnectionTestResultDto {
  ok: boolean;
  mode: AiConfigMode;
  provider: AiProviderId;
  model: string;
  latencyMs: number;
  outcome: AiUsageOutcome;
  errorCode: string | null;
}
```

- Records an `AiUsageEvent` with `featureSource: 'connection_test'` and an `AuditLog` (`ai_config.connection_tested`).
- Never leaks `apiKey` in response, error messages, or logs.

---

### `GET /api/v1/workspaces/:workspaceId/ai/usage?month=YYYY-MM`

- `month`: optional UTC month in `YYYY-MM` format; defaults to current UTC month. Invalid format → `400 VALIDATION_ERROR`.

Returns `200 MonthlyAiUsageSummaryDto`:

```ts
export interface AiUsageBreakdownItemDto {
  featureSource: AiFeatureSource;
  mode: AiConfigMode;
  requests: number;
  totalTokens: number;
  estimatedCostUsd: number;
}

export interface MonthlyAiUsageSummaryDto {
  month: string; // YYYY-MM (UTC)
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  monthlyTokenLimit: number;
  percentUsed: number; // 0..100+ rounded to 1 decimal
  quotaStatus: AiQuotaStatus; // 'ok' (<80), 'warning' (80..99.9), 'exceeded' (>=100)
  estimatedCostUsd: number;
  breakdown: AiUsageBreakdownItemDto[];
}
```

---

## 2. Error Codes (`packages/contracts/src/auth.ts`)

| HTTP Status | Error Code                   | When                                                                                   |
| :---------- | :--------------------------- | :------------------------------------------------------------------------------------- |
| `400`       | `VALIDATION_ERROR`           | Invalid input shape, bad `month`, out-of-range `monthlyTokenLimit`, invalid key length |
| `400`       | `AI_MODEL_PROVIDER_MISMATCH` | Selected model does not belong to selected provider                                    |
| `400`       | `AI_API_KEY_REQUIRED`        | Switching to `byo_key` (or changing provider in `byo_key`) without an API key          |
| `403`       | `INSUFFICIENT_ROLE`          | Agent attempts `PATCH /ai/config` or `POST /ai/config/test-connection`                 |
| `403`       | `TENANT_ACCESS_DENIED`       | Authenticated user does not belong to `:workspaceId`                                   |
| `409`       | `AI_CONFIG_VERSION_CONFLICT` | `expectedVersion` does not match current persisted version                             |
| `429`       | `AI_QUOTA_EXCEEDED`          | Workspace reached/exceeded `monthlyTokenLimit`                                         |
| `429`       | `RATE_LIMITED`               | Too many connection test requests                                                      |
| `503`       | `AI_PROVIDER_NOT_CONFIGURED` | Managed mode selected for a provider whose platform env key is unset                   |

---

## 3. Internal NestJS Service Contract (`AiExecutionService` — exported by `AiModule`)

Consumed by `017-copilot-runtime-sse` and future F11 WhatsApp AI without importing any `@ai-sdk/*` types:

```ts
export interface AiToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>; // JSON Schema object
}

export interface AiChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  toolCallId?: string;
  toolName?: string;
  toolCalls?: AiToolCall[];
}

export interface AiToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface AiGenerateRequest {
  tenantId: string;
  featureSource: AiFeatureSource;
  messages: AiChatMessage[];
  tools?: AiToolDefinition[];
  maxOutputTokens?: number;
  temperature?: number;
  actorUserId?: string;
  requestId?: string;
}

export interface AiGenerateResult {
  text: string;
  toolCalls: AiToolCall[];
  finishReason: 'stop' | 'tool_calls' | 'length' | 'error';
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    estimatedCostMicroUsd: number;
  };
  provider: AiProviderId;
  model: string;
  mode: AiConfigMode;
  latencyMs: number;
}

export type AiStreamEvent =
  | { type: 'text_delta'; delta: string }
  | { type: 'tool_call'; toolCall: AiToolCall }
  | { type: 'completed'; result: AiGenerateResult };
```
