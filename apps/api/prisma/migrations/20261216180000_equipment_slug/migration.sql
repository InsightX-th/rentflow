-- URL name of a product. Only the top-level equipment of a product carries one.
ALTER TABLE "equipment" ADD COLUMN "slug" TEXT;
CREATE UNIQUE INDEX "equipment_slug_key" ON "equipment"("slug");
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_slug_root_check" CHECK ("slug" IS NULL OR "parentId" IS NULL);
