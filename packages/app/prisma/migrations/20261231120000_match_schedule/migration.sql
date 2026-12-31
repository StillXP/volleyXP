-- Match schedules: a venue's time zone, when a stage starts and how long its matches get,
-- and which matches an organizer moved. It only adds, so the version of the app that is
-- running while this is deployed keeps working.

-- AlterTable
ALTER TABLE "Location" ADD COLUMN "timeZone" TEXT;

-- AlterTable
ALTER TABLE "Stage" ADD COLUMN "firstMatchMinute" INTEGER,
ADD COLUMN "matchMinutes" INTEGER;

-- AlterTable
ALTER TABLE "Match" ADD COLUMN "movedByHand" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "Match_courtId_scheduledTime_idx" ON "Match"("courtId", "scheduledTime");
