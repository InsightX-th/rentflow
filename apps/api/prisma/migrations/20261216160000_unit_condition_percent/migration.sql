-- Condition of each unit as a percentage; NULL means it has not been assessed yet.
ALTER TABLE "equipment_units" ADD COLUMN "conditionPercent" SMALLINT;
ALTER TABLE "equipment_units" ADD CONSTRAINT "equipment_units_conditionPercent_range"
  CHECK ("conditionPercent" IS NULL OR ("conditionPercent" BETWEEN 0 AND 100));
