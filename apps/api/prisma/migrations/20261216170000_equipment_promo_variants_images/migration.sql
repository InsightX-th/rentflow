-- Promotional daily rate, condition and condition variants of an equipment model.
ALTER TABLE "equipment" ADD COLUMN "promoRate" DECIMAL(10,2);
ALTER TABLE "equipment" ADD COLUMN "conditionPercent" SMALLINT;
ALTER TABLE "equipment" ADD COLUMN "parentId" TEXT;
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_parentId_fkey"
  FOREIGN KEY ("parentId") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_promoRate_range"
  CHECK ("promoRate" IS NULL OR ("promoRate" >= 0 AND "promoRate" < "dailyRate"));
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_conditionPercent_range"
  CHECK ("conditionPercent" IS NULL OR ("conditionPercent" BETWEEN 0 AND 100));
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_parent_not_self" CHECK ("parentId" IS NULL OR "parentId" <> "id");
CREATE INDEX "equipment_parentId_idx" ON "equipment"("parentId");

-- Photos of an equipment model (its condition at the time it was added), stored in S3.
CREATE TABLE "equipment_images" (
    "id" TEXT NOT NULL,
    "equipmentId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "equipment_images_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "equipment_images_key_key" ON "equipment_images"("key");
CREATE INDEX "equipment_images_equipmentId_sortOrder_idx" ON "equipment_images"("equipmentId", "sortOrder");
ALTER TABLE "equipment_images" ADD CONSTRAINT "equipment_images_equipmentId_fkey"
  FOREIGN KEY ("equipmentId") REFERENCES "equipment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
