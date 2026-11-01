-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "client_message_id" VARCHAR(64),
ADD COLUMN     "send_attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "sending_at" TIMESTAMPTZ(6),
ADD COLUMN     "sent_by_user_id" UUID;

-- CreateIndex
CREATE INDEX "messages_delivery_status_sending_at_idx" ON "messages"("delivery_status", "sending_at");

-- CreateIndex
CREATE UNIQUE INDEX "messages_conversation_id_client_message_id_key" ON "messages"("conversation_id", "client_message_id");

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_sent_by_user_id_fkey" FOREIGN KEY ("sent_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

