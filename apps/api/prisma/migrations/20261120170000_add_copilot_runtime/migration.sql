-- CreateEnum
CREATE TYPE "copilot_run_status" AS ENUM (
  'running',
  'needs_clarification',
  'awaiting_local_fetch',
  'awaiting_confirmation',
  'awaiting_approval',
  'completed',
  'failed',
  'cancelled'
);

-- CreateTable
CREATE TABLE "copilot_sessions" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "system_id" UUID NOT NULL,
  "external_user_id" VARCHAR(120) NOT NULL,
  "external_user_name" VARCHAR(120),
  "external_user_roles" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "locale" "language_code" NOT NULL DEFAULT 'ar',
  "last_context_json" JSONB,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "copilot_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "copilot_runs" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "session_id" UUID NOT NULL,
  "system_id" UUID NOT NULL,
  "user_prompt" TEXT NOT NULL,
  "status" "copilot_run_status" NOT NULL DEFAULT 'running',
  "messages_json" JSONB NOT NULL,
  "decision_summary" VARCHAR(500),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "copilot_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "action_executions" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "system_id" UUID NOT NULL,
  "run_id" UUID NOT NULL,
  "action_id" UUID NOT NULL,
  "idempotency_key" VARCHAR(80) NOT NULL,
  "requested_by_external_user_id" VARCHAR(120) NOT NULL,
  "resolved_params_json" JSONB NOT NULL,
  "payload_hash" CHAR(64) NOT NULL,
  "status" "copilot_run_status" NOT NULL DEFAULT 'awaiting_confirmation',
  "http_status" INTEGER,
  "redacted_response_json" JSONB,
  "error_message" VARCHAR(500),
  "duration_ms" INTEGER,
  "executed_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "action_executions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "copilot_sessions_tenant_id_system_id_external_user_id_idx" ON "copilot_sessions"("tenant_id", "system_id", "external_user_id");
CREATE INDEX "copilot_runs_tenant_id_session_id_created_at_idx" ON "copilot_runs"("tenant_id", "session_id", "created_at");
CREATE UNIQUE INDEX "action_executions_idempotency_key_key" ON "action_executions"("idempotency_key");
CREATE INDEX "action_executions_tenant_id_run_id_idx" ON "action_executions"("tenant_id", "run_id");
CREATE INDEX "action_executions_tenant_id_system_id_created_at_idx" ON "action_executions"("tenant_id", "system_id", "created_at");

-- AddForeignKey
ALTER TABLE "copilot_sessions"
  ADD CONSTRAINT "copilot_sessions_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "copilot_sessions"
  ADD CONSTRAINT "copilot_sessions_system_id_fkey"
  FOREIGN KEY ("system_id") REFERENCES "external_systems"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "copilot_runs"
  ADD CONSTRAINT "copilot_runs_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "copilot_runs"
  ADD CONSTRAINT "copilot_runs_session_id_fkey"
  FOREIGN KEY ("session_id") REFERENCES "copilot_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "copilot_runs"
  ADD CONSTRAINT "copilot_runs_system_id_fkey"
  FOREIGN KEY ("system_id") REFERENCES "external_systems"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "action_executions"
  ADD CONSTRAINT "action_executions_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "action_executions"
  ADD CONSTRAINT "action_executions_system_id_fkey"
  FOREIGN KEY ("system_id") REFERENCES "external_systems"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "action_executions"
  ADD CONSTRAINT "action_executions_run_id_fkey"
  FOREIGN KEY ("run_id") REFERENCES "copilot_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "action_executions"
  ADD CONSTRAINT "action_executions_action_id_fkey"
  FOREIGN KEY ("action_id") REFERENCES "action_definitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
