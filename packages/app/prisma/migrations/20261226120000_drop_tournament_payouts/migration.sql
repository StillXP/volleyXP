-- Prizes live on Event now, and nothing reads Tournament.payouts. Stop instead of losing
-- any that were saved on a tournament and never moved to its events.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Tournament" WHERE "payouts" IS NOT NULL AND "payouts" NOT IN ('null'::jsonb, '[]'::jsonb)) THEN
    RAISE EXCEPTION 'Some tournaments still have prizes in "payouts". Move them to their events first.';
  END IF;
END $$;

-- AlterTable
ALTER TABLE "Tournament" DROP COLUMN "payouts";
