-- CreateEnum
CREATE TYPE "plan_tier" AS ENUM ('trial', 'starter', 'growth', 'enterprise');

-- AlterTable
ALTER TABLE "tenants"
ADD COLUMN "plan_tier" "plan_tier" NOT NULL DEFAULT 'trial',
ADD COLUMN "trial_ends_at" TIMESTAMPTZ(6),
ADD COLUMN "status_reason" VARCHAR(255);
