-- CreateEnum
CREATE TYPE "external_system_environment" AS ENUM ('staging', 'production');

-- CreateEnum
CREATE TYPE "execution_mode" AS ENUM ('browser_proxy', 'user_token_passthrough', 'server_act_as');

-- CreateEnum
CREATE TYPE "external_system_status" AS ENUM ('active', 'disabled');

-- CreateEnum
CREATE TYPE "action_http_method" AS ENUM ('GET', 'POST', 'PUT', 'PATCH', 'DELETE');

-- CreateEnum
CREATE TYPE "action_risk_tier" AS ENUM (
  'tier_0_read',
  'tier_1_write_low',
  'tier_2_write_high',
  'tier_3_blocked'
);

-- CreateTable
CREATE TABLE "external_systems" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "environment" "external_system_environment" NOT NULL,
  "execution_mode" "execution_mode" NOT NULL DEFAULT 'browser_proxy',
  "base_url" VARCHAR(2048) NOT NULL,
  "allowed_domains" TEXT[] NOT NULL,
  "identity_endpoint" VARCHAR(512),
  "handshake_endpoint" VARCHAR(512),
  "public_key" VARCHAR(80) NOT NULL,
  "encrypted_service_api_key" TEXT,
  "encrypted_jwt_signing_secret" TEXT,
  "encrypted_signing_secret" TEXT,
  "status" "external_system_status" NOT NULL DEFAULT 'active',
  "version" INTEGER NOT NULL DEFAULT 1,
  "updated_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "external_systems_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "action_definitions" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "system_id" UUID NOT NULL,
  "slug" VARCHAR(80) NOT NULL,
  "display_name_ar" VARCHAR(120) NOT NULL,
  "display_name_en" VARCHAR(120) NOT NULL,
  "description" VARCHAR(1000) NOT NULL,
  "http_method" "action_http_method" NOT NULL,
  "path_template" VARCHAR(512) NOT NULL,
  "input_schema_json" JSONB NOT NULL,
  "request_mapping_json" JSONB,
  "response_root_path" VARCHAR(200),
  "error_message_path" VARCHAR(200),
  "server_bound_params_json" JSONB,
  "lookup_bindings_json" JSONB,
  "output_allowlist" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "risk_tier" "action_risk_tier" NOT NULL DEFAULT 'tier_1_write_low',
  "required_roles" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "required_permissions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "is_enabled" BOOLEAN NOT NULL DEFAULT false,
  "version" INTEGER NOT NULL DEFAULT 1,
  "updated_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "action_definitions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "external_systems_public_key_key" ON "external_systems"("public_key");
CREATE INDEX "external_systems_tenant_id_status_idx" ON "external_systems"("tenant_id", "status");
CREATE UNIQUE INDEX "action_definitions_tenant_id_system_id_slug_key" ON "action_definitions"("tenant_id", "system_id", "slug");
CREATE INDEX "action_definitions_tenant_id_system_id_is_enabled_idx" ON "action_definitions"("tenant_id", "system_id", "is_enabled");

-- AddForeignKey
ALTER TABLE "external_systems"
  ADD CONSTRAINT "external_systems_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "external_systems"
  ADD CONSTRAINT "external_systems_updated_by_user_id_fkey"
  FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "action_definitions"
  ADD CONSTRAINT "action_definitions_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "action_definitions"
  ADD CONSTRAINT "action_definitions_system_id_fkey"
  FOREIGN KEY ("system_id") REFERENCES "external_systems"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "action_definitions"
  ADD CONSTRAINT "action_definitions_updated_by_user_id_fkey"
  FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
