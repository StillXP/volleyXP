-- Storage for the tournament and event editor: a tournament's courts and streams, event
-- days, each stage's day, courts, pool size and match format, links between stages, and
-- saved format templates. It only adds, so the version of the app that is running while
-- this is deployed keeps working.

-- AlterTable
ALTER TABLE "Event" ADD COLUMN     "days" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "firstDay" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "Stage" ADD COLUMN     "day" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "matchFormat" JSONB,
ADD COLUMN     "poolSize" INTEGER;

-- CreateTable
CREATE TABLE "TournamentCourt" (
    "tournamentId" TEXT NOT NULL,
    "courtId" TEXT NOT NULL,

    CONSTRAINT "TournamentCourt_pkey" PRIMARY KEY ("tournamentId","courtId")
);

-- CreateTable
CREATE TABLE "LiveStream" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "courtId" TEXT,

    CONSTRAINT "LiveStream_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StageCourt" (
    "stageId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "courtId" TEXT NOT NULL,

    CONSTRAINT "StageCourt_pkey" PRIMARY KEY ("stageId","courtId")
);

-- CreateTable
CREATE TABLE "StageLink" (
    "fromStageId" TEXT NOT NULL,
    "place" INTEGER NOT NULL,
    "andBelow" BOOLEAN NOT NULL DEFAULT false,
    "toStageId" TEXT NOT NULL,

    CONSTRAINT "StageLink_pkey" PRIMARY KEY ("fromStageId","place")
);

-- CreateTable
CREATE TABLE "FormatTemplate" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "teamSize" INTEGER NOT NULL,
    "entryCap" INTEGER NOT NULL,
    "days" INTEGER NOT NULL DEFAULT 1,
    "stages" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FormatTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LiveStream_tournamentId_courtId_key" ON "LiveStream"("tournamentId", "courtId");

-- CreateIndex
CREATE INDEX "StageLink_toStageId_idx" ON "StageLink"("toStageId");

-- CreateIndex
CREATE UNIQUE INDEX "FormatTemplate_ownerId_name_key" ON "FormatTemplate"("ownerId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Stage_id_eventId_key" ON "Stage"("id", "eventId");

-- AddForeignKey
ALTER TABLE "TournamentCourt" ADD CONSTRAINT "TournamentCourt_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentCourt" ADD CONSTRAINT "TournamentCourt_courtId_fkey" FOREIGN KEY ("courtId") REFERENCES "Court"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LiveStream" ADD CONSTRAINT "LiveStream_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LiveStream" ADD CONSTRAINT "LiveStream_courtId_fkey" FOREIGN KEY ("courtId") REFERENCES "Court"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StageCourt" ADD CONSTRAINT "StageCourt_stageId_eventId_fkey" FOREIGN KEY ("stageId", "eventId") REFERENCES "Stage"("id", "eventId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StageCourt" ADD CONSTRAINT "StageCourt_eventId_courtId_fkey" FOREIGN KEY ("eventId", "courtId") REFERENCES "EventCourt"("eventId", "courtId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StageLink" ADD CONSTRAINT "StageLink_fromStageId_fkey" FOREIGN KEY ("fromStageId") REFERENCES "Stage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StageLink" ADD CONSTRAINT "StageLink_toStageId_fkey" FOREIGN KEY ("toStageId") REFERENCES "Stage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FormatTemplate" ADD CONSTRAINT "FormatTemplate_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Tournaments start with every court of their venue, and any other venue court their
-- events already use.
INSERT INTO "TournamentCourt" ("tournamentId", "courtId")
SELECT t."id", c."id" FROM "Tournament" t JOIN "Court" c ON c."locationId" = t."locationId"
UNION
SELECT e."tournamentId", c."id" FROM "EventCourt" ec
JOIN "Event" e ON e."id" = ec."eventId"
JOIN "Court" c ON c."id" = ec."courtId"
WHERE c."locationId" IS NOT NULL;
