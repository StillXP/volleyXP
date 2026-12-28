-- An event, and so its tournament, can be published before registration opens. It only
-- adds, so the version of the app that is running while this is deployed keeps working.

-- AlterEnum
ALTER TYPE "TournamentStatus" ADD VALUE 'PUBLISHED' AFTER 'DRAFT';

-- AlterEnum
ALTER TYPE "EventStatus" ADD VALUE 'PUBLISHED' AFTER 'DRAFT';
