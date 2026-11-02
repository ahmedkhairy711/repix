-- DropForeignKey
ALTER TABLE "knowledge_entries" DROP CONSTRAINT "knowledge_entries_branch_entry_id_fkey";

-- AddForeignKey
ALTER TABLE "knowledge_entries" ADD CONSTRAINT "knowledge_entries_branch_entry_id_fkey" FOREIGN KEY ("branch_entry_id") REFERENCES "knowledge_entries"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
