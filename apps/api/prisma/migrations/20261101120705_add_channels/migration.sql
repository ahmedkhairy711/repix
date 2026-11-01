-- CreateEnum
CREATE TYPE "channel_provider" AS ENUM ('whatsapp', 'messenger');

-- CreateEnum
CREATE TYPE "channel_status" AS ENUM ('connected', 'needs_attention', 'disconnected');

-- CreateTable
CREATE TABLE "channels" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "provider" "channel_provider" NOT NULL,
    "external_account_id" VARCHAR(128) NOT NULL,
    "display_name" VARCHAR(120) NOT NULL,
    "status" "channel_status" NOT NULL DEFAULT 'connected',
    "status_error_code" VARCHAR(64),
    "last_checked_at" TIMESTAMPTZ(6),
    "connected_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "channels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "channel_credentials" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "channel_id" UUID NOT NULL,
    "ciphertext" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "channel_credentials_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "channels_tenant_id_status_idx" ON "channels"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "channels_provider_external_account_id_key" ON "channels"("provider", "external_account_id");

-- CreateIndex
CREATE UNIQUE INDEX "channel_credentials_channel_id_key" ON "channel_credentials"("channel_id");

-- CreateIndex
CREATE INDEX "channel_credentials_tenant_id_idx" ON "channel_credentials"("tenant_id");

-- AddForeignKey
ALTER TABLE "channels" ADD CONSTRAINT "channels_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_credentials" ADD CONSTRAINT "channel_credentials_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_credentials" ADD CONSTRAINT "channel_credentials_channel_id_fkey" FOREIGN KEY ("channel_id") REFERENCES "channels"("id") ON DELETE CASCADE ON UPDATE CASCADE;
