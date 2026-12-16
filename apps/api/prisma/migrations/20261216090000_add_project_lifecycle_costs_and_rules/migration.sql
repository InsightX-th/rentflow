-- AlterTable
ALTER TABLE "assignments" ADD COLUMN     "dailyRate" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'PENDING';

-- AlterTable
ALTER TABLE "company_profile" ADD COLUMN     "dayRates" JSONB NOT NULL DEFAULT '[1,1.5,2,2.5,3,3.25,3.5]',
ADD COLUMN     "extraDayRate" DECIMAL(6,2) NOT NULL DEFAULT 0.25,
ADD COLUMN     "overtimeHours" INTEGER NOT NULL DEFAULT 8;

-- AlterTable
ALTER TABLE "customers" ADD COLUMN     "creditDays" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "creditLimit" DECIMAL(12,2),
ADD COLUMN     "discountPercent" DECIMAL(5,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "milestones" JSONB;

-- AlterTable
ALTER TABLE "tasks" ADD COLUMN     "priority" TEXT NOT NULL DEFAULT 'NORMAL',
ADD COLUMN     "projectId" TEXT;

-- AlterTable
ALTER TABLE "transport_trips" ADD COLUMN     "cost" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN     "distanceKm" INTEGER;

-- AlterTable
ALTER TABLE "warehouses" ADD COLUMN     "manager" TEXT,
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "province" TEXT;

-- CreateTable
CREATE TABLE "expenses" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'OTHER',
    "description" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "spentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "expenses_projectId_idx" ON "expenses"("projectId");

-- CreateIndex
CREATE INDEX "assignments_projectId_idx" ON "assignments"("projectId");

-- CreateIndex
CREATE INDEX "tasks_projectId_idx" ON "tasks"("projectId");

-- CreateIndex
CREATE INDEX "transport_trips_projectId_idx" ON "transport_trips"("projectId");

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- The single "in progress" step is now several; jobs that were under way are on site.
UPDATE "projects" SET "status" = 'ON_SITE' WHERE "status" = 'IN_PROGRESS';
-- People already on the schedule had been agreed with before this field existed.
UPDATE "assignments" SET "status" = 'ACCEPTED';
