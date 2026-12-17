-- Where a session is being used from right now. Sessions from before this fill in on their next request.
ALTER TABLE "sessions" ADD COLUMN "ip" TEXT,
ADD COLUMN "country" TEXT,
ADD COLUMN "userAgent" TEXT,
ADD COLUMN "model" TEXT,
ADD COLUMN "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
