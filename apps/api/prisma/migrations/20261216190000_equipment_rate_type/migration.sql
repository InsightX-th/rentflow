-- How dailyRate is charged: DAILY per day with the multi-day multiplier, FLAT once per booking whatever its length.
ALTER TABLE "equipment" ADD COLUMN "rateType" TEXT NOT NULL DEFAULT 'DAILY';
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_rateType_check" CHECK ("rateType" IN ('DAILY', 'FLAT'));
