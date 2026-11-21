-- CreateEnum
CREATE TYPE "policy_rule_effect" AS ENUM ('allow', 'confirm', 'require_approval', 'deny');

-- CreateEnum
CREATE TYPE "approval_request_status" AS ENUM ('pending', 'approved', 'rejected', 'expired');

-- CreateTable
CREATE TABLE "action_policy_rules" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "action_id" UUID NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "condition_expr_json" JSONB NOT NULL,
  "effect" "policy_rule_effect" NOT NULL,
  "approver_roles" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "priority" INTEGER NOT NULL DEFAULT 100,
  "is_enabled" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "action_policy_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_requests" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "system_id" UUID NOT NULL,
  "action_id" UUID NOT NULL,
  "execution_id" VARCHAR(80) NOT NULL,
  "requested_by_external_user_id" VARCHAR(120) NOT NULL,
  "requested_by_name" VARCHAR(120),
  "required_approver_roles" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "summary_text" VARCHAR(500) NOT NULL,
  "payload_hash" CHAR(64) NOT NULL,
  "redacted_payload_json" JSONB NOT NULL,
  "status" "approval_request_status" NOT NULL DEFAULT 'pending',
  "decided_by_external_user_id" VARCHAR(120),
  "decided_by_workspace_user_id" UUID,
  "decision_reason" VARCHAR(500),
  "decided_at" TIMESTAMPTZ(6),
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "approval_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "action_policy_rules_tenant_id_action_id_priority_idx" ON "action_policy_rules"("tenant_id", "action_id", "priority");
CREATE UNIQUE INDEX "approval_requests_execution_id_key" ON "approval_requests"("execution_id");
CREATE INDEX "approval_requests_tenant_id_status_expires_at_idx" ON "approval_requests"("tenant_id", "status", "expires_at");
CREATE INDEX "approval_requests_tenant_id_system_id_status_idx" ON "approval_requests"("tenant_id", "system_id", "status");

-- AddForeignKey
ALTER TABLE "action_policy_rules"
  ADD CONSTRAINT "action_policy_rules_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "action_policy_rules"
  ADD CONSTRAINT "action_policy_rules_action_id_fkey"
  FOREIGN KEY ("action_id") REFERENCES "action_definitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "approval_requests"
  ADD CONSTRAINT "approval_requests_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "approval_requests"
  ADD CONSTRAINT "approval_requests_system_id_fkey"
  FOREIGN KEY ("system_id") REFERENCES "external_systems"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "approval_requests"
  ADD CONSTRAINT "approval_requests_action_id_fkey"
  FOREIGN KEY ("action_id") REFERENCES "action_definitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
