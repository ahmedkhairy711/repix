-- CreateEnum
CREATE TYPE "ai_provider_id" AS ENUM ('gemini', 'openai', 'anthropic');

-- CreateEnum
CREATE TYPE "ai_config_mode" AS ENUM ('managed', 'byo_key');

-- CreateEnum
CREATE TYPE "ai_feature_source" AS ENUM ('copilot', 'messaging', 'connection_test', 'eval');

-- CreateEnum
CREATE TYPE "ai_usage_outcome" AS ENUM (
  'success',
  'auth_error',
  'rate_limited',
  'quota_exceeded',
  'timeout',
  'invalid_request',
  'provider_not_configured',
  'provider_error'
);

-- CreateTable
CREATE TABLE "tenant_ai_configs" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "mode" "ai_config_mode" NOT NULL DEFAULT 'managed',
  "provider" "ai_provider_id" NOT NULL DEFAULT 'gemini',
  "model" VARCHAR(80) NOT NULL,
  "encrypted_api_key" TEXT,
  "api_key_hint" VARCHAR(8),
  "monthly_token_limit" INTEGER NOT NULL DEFAULT 500000,
  "version" INTEGER NOT NULL DEFAULT 1,
  "updated_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "tenant_ai_configs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_tenant_ai_configs_limit_positive" CHECK ("monthly_token_limit" > 0),
  CONSTRAINT "chk_tenant_ai_configs_byo_key_consistency" CHECK (
    ("mode" = 'byo_key' AND "encrypted_api_key" IS NOT NULL)
    OR ("mode" = 'managed' AND "encrypted_api_key" IS NULL AND "api_key_hint" IS NULL)
  )
);

-- CreateTable
CREATE TABLE "ai_usage_events" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "feature_source" "ai_feature_source" NOT NULL,
  "mode" "ai_config_mode" NOT NULL,
  "provider" "ai_provider_id" NOT NULL,
  "model" VARCHAR(80) NOT NULL,
  "prompt_tokens" INTEGER NOT NULL DEFAULT 0,
  "completion_tokens" INTEGER NOT NULL DEFAULT 0,
  "total_tokens" INTEGER NOT NULL DEFAULT 0,
  "estimated_cost_micro_usd" INTEGER NOT NULL DEFAULT 0,
  "latency_ms" INTEGER NOT NULL DEFAULT 0,
  "outcome" "ai_usage_outcome" NOT NULL,
  "error_code" VARCHAR(64),
  "actor_user_id" UUID,
  "request_id" VARCHAR(64),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ai_usage_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_ai_usage_events_non_negative" CHECK (
    "prompt_tokens" >= 0
    AND "completion_tokens" >= 0
    AND "total_tokens" >= 0
    AND "estimated_cost_micro_usd" >= 0
    AND "latency_ms" >= 0
  )
);

-- CreateIndex
CREATE UNIQUE INDEX "tenant_ai_configs_tenant_id_key" ON "tenant_ai_configs"("tenant_id");

-- CreateIndex
CREATE INDEX "ai_usage_events_tenant_id_created_at_idx" ON "ai_usage_events"("tenant_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_usage_events_tenant_id_feature_source_created_at_idx" ON "ai_usage_events"("tenant_id", "feature_source", "created_at");

-- AddForeignKey
ALTER TABLE "tenant_ai_configs"
  ADD CONSTRAINT "tenant_ai_configs_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_ai_configs"
  ADD CONSTRAINT "tenant_ai_configs_updated_by_user_id_fkey"
  FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_usage_events"
  ADD CONSTRAINT "ai_usage_events_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_usage_events"
  ADD CONSTRAINT "ai_usage_events_actor_user_id_fkey"
  FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
