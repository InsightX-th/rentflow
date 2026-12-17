-- NULL keeps activity and sign-in history forever.
ALTER TABLE "company_profile" ADD COLUMN "logRetentionDays" INTEGER;
