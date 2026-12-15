ALTER TABLE "quotations"
    ADD COLUMN "discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    ADD COLUMN "shippingFee" DECIMAL(12,2) NOT NULL DEFAULT 0,
    ADD COLUMN "depositPercent" INTEGER NOT NULL DEFAULT 0 CHECK ("depositPercent" BETWEEN 0 AND 100),
    ADD COLUMN "shippingMethod" TEXT;

ALTER TABLE "projects" ADD COLUMN "warehouseStage" TEXT NOT NULL DEFAULT 'BOOKED';
-- Existing projects start at the stage their reservations already show.
UPDATE "projects" p SET "warehouseStage" = 'OUT'
  WHERE EXISTS (SELECT 1 FROM "reservations" r WHERE r."projectId" = p."id" AND r."status" = 'OUT');
UPDATE "projects" p SET "warehouseStage" = 'RETURNED'
  WHERE EXISTS (SELECT 1 FROM "reservations" r WHERE r."projectId" = p."id" AND r."status" = 'RETURNED')
    AND NOT EXISTS (SELECT 1 FROM "reservations" r WHERE r."projectId" = p."id" AND r."status" IN ('OUT', 'RESERVED'));

CREATE TABLE "role_permissions" (
    "role" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "level" TEXT NOT NULL CHECK ("level" IN ('NONE', 'READ', 'WRITE')),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role", "resource")
);

CREATE TABLE "company_profile" (
    "id" TEXT NOT NULL DEFAULT 'default' CHECK ("id" = 'default'),
    "nameTh" TEXT NOT NULL DEFAULT '',
    "nameEn" TEXT NOT NULL DEFAULT '',
    "taxId" TEXT NOT NULL DEFAULT '',
    "branch" TEXT NOT NULL DEFAULT '',
    "address" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "website" TEXT NOT NULL DEFAULT '',
    "logo" TEXT,
    "banks" JSONB NOT NULL DEFAULT '[]',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "company_profile_pkey" PRIMARY KEY ("id")
);
