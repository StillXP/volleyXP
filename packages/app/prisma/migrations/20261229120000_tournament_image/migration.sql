-- A tournament's image, as its path in storage. It only adds, so the version of the app
-- that is running while this is deployed keeps working.

-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN "imagePath" TEXT;
