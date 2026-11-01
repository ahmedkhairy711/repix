-- CreateEnum
CREATE TYPE "business_category" AS ENUM ('clinic_medical', 'beauty_salon', 'apparel_retail', 'restaurant_cafe', 'education_training', 'real_estate', 'services', 'other');

-- CreateTable
CREATE TABLE "business_profiles" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "category" "business_category",
    "category_custom_label" VARCHAR(60),
    "description" VARCHAR(500),
    "public_phone" VARCHAR(20),
    "public_whatsapp" VARCHAR(20),
    "business_email" VARCHAR(255),
    "website" VARCHAR(2048),
    "governorate_city" VARCHAR(120),
    "street_address" VARCHAR(250),
    "map_link" VARCHAR(2048),
    "working_hours" JSONB,
    "version" INTEGER NOT NULL DEFAULT 1,
    "hours_version" INTEGER NOT NULL DEFAULT 1,
    "updated_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "business_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "business_profiles_tenant_id_key" ON "business_profiles"("tenant_id");

-- AddForeignKey
ALTER TABLE "business_profiles" ADD CONSTRAINT "business_profiles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_profiles" ADD CONSTRAINT "business_profiles_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Backfill: every existing workspace receives exactly one profile (FR-008).
INSERT INTO "business_profiles" ("id", "tenant_id", "updated_at")
SELECT gen_random_uuid(), "id", CURRENT_TIMESTAMP FROM "tenants";
