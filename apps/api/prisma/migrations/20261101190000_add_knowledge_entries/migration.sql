-- CreateEnum
CREATE TYPE "knowledge_entry_type" AS ENUM ('service', 'faq', 'policy', 'branch', 'closure');

-- CreateEnum
CREATE TYPE "knowledge_entry_state" AS ENUM ('draft', 'approved', 'archived');

-- CreateTable
CREATE TABLE "knowledge_entries" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "type" "knowledge_entry_type" NOT NULL,
    "state" "knowledge_entry_state" NOT NULL DEFAULT 'draft',
    "content" JSONB NOT NULL,
    "pending_content" JSONB,
    "search_text" TEXT NOT NULL DEFAULT '',
    "starts_on" DATE,
    "ends_on" DATE,
    "branch_entry_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by_user_id" UUID,
    "updated_by_user_id" UUID,
    "approved_by_user_id" UUID,
    "approved_at" TIMESTAMPTZ(6),
    "pending_by_user_id" UUID,
    "pending_at" TIMESTAMPTZ(6),
    "archived_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "knowledge_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "knowledge_entries_tenant_id_state_type_idx" ON "knowledge_entries"("tenant_id", "state", "type");

-- CreateIndex
CREATE INDEX "knowledge_entries_tenant_id_type_ends_on_idx" ON "knowledge_entries"("tenant_id", "type", "ends_on");

-- AddForeignKey
ALTER TABLE "knowledge_entries" ADD CONSTRAINT "knowledge_entries_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_entries" ADD CONSTRAINT "knowledge_entries_branch_entry_id_fkey" FOREIGN KEY ("branch_entry_id") REFERENCES "knowledge_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_entries" ADD CONSTRAINT "knowledge_entries_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_entries" ADD CONSTRAINT "knowledge_entries_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_entries" ADD CONSTRAINT "knowledge_entries_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_entries" ADD CONSTRAINT "knowledge_entries_pending_by_user_id_fkey" FOREIGN KEY ("pending_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Pending changes exist only on approved entries (FR-005).
ALTER TABLE "knowledge_entries" ADD CONSTRAINT "knowledge_entries_pending_only_approved"
  CHECK ("pending_content" IS NULL OR "state" = 'approved');

-- Closure date and branch columns belong to closures only, with an ordered range (FR-015).
ALTER TABLE "knowledge_entries" ADD CONSTRAINT "knowledge_entries_closure_columns"
  CHECK (
    ("type" = 'closure' AND "starts_on" IS NOT NULL AND "ends_on" IS NOT NULL AND "ends_on" >= "starts_on")
    OR ("type" <> 'closure' AND "starts_on" IS NULL AND "ends_on" IS NULL AND "branch_entry_id" IS NULL)
  );
