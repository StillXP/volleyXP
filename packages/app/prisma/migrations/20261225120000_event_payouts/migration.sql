-- Prizes belong to an event rather than the whole tournament. Tournament.payouts stays
-- for now: the version of the app that is running while this is deployed still reads it.

-- AlterTable
ALTER TABLE "Event" ADD COLUMN "payouts" JSONB;
