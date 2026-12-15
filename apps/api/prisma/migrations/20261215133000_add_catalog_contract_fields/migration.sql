ALTER TABLE "customers" ADD COLUMN "group" TEXT;
ALTER TABLE "contracts"
    ADD COLUMN "deposit" DECIMAL(12,2) NOT NULL DEFAULT 0,
    ADD COLUMN "securityDeposit" DECIMAL(12,2) NOT NULL DEFAULT 0,
    ADD COLUMN "acceptedBy" TEXT,
    ADD COLUMN "acceptedAt" TIMESTAMP(3),
    ADD COLUMN "acceptanceRecordedById" TEXT;

CREATE TABLE "equipment_kits" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "equipment_kits_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "equipment_kits_name_key" ON "equipment_kits"("name");

CREATE TABLE "equipment_kit_items" (
    "kitId" TEXT NOT NULL,
    "equipmentId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
    CONSTRAINT "equipment_kit_items_pkey" PRIMARY KEY ("kitId", "equipmentId"),
    CONSTRAINT "equipment_kit_items_kitId_fkey" FOREIGN KEY ("kitId") REFERENCES "equipment_kits"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "equipment_kit_items_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "equipment_kit_items_equipmentId_idx" ON "equipment_kit_items"("equipmentId");
