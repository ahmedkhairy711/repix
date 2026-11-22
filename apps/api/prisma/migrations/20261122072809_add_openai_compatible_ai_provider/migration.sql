-- AlterEnum
ALTER TYPE "ai_provider_id" ADD VALUE 'openai_compatible';

-- AlterTable
ALTER TABLE "ai_usage_events" ALTER COLUMN "model" SET DATA TYPE VARCHAR(120);

-- AlterTable
ALTER TABLE "tenant_ai_configs" ADD COLUMN     "base_url" VARCHAR(512),
ALTER COLUMN "model" SET DATA TYPE VARCHAR(120);
