-- CreateEnum
CREATE TYPE "webhook_event_status" AS ENUM ('received', 'processing', 'processed', 'failed', 'invalid', 'unroutable');

-- CreateTable
CREATE TABLE "webhook_events" (
    "id" UUID NOT NULL,
    "tenant_id" UUID,
    "channel_id" UUID,
    "provider" "channel_provider" NOT NULL,
    "external_event_id" VARCHAR(255) NOT NULL,
    "external_account_id" VARCHAR(128),
    "raw_payload" TEXT NOT NULL,
    "status" "webhook_event_status" NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error_code" VARCHAR(64),
    "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(6),
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "webhook_events_tenant_id_status_received_at_idx" ON "webhook_events"("tenant_id", "status", "received_at");

-- CreateIndex
CREATE INDEX "webhook_events_status_updated_at_idx" ON "webhook_events"("status", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "webhook_events_provider_external_event_id_key" ON "webhook_events"("provider", "external_event_id");

-- AddForeignKey
ALTER TABLE "webhook_events" ADD CONSTRAINT "webhook_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhook_events" ADD CONSTRAINT "webhook_events_channel_id_fkey" FOREIGN KEY ("channel_id") REFERENCES "channels"("id") ON DELETE SET NULL ON UPDATE CASCADE;
