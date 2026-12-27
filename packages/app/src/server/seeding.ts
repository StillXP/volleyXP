import type { Prisma } from "../generated/prisma/client";

/**
 * The teams taking part, in seed order: unseeded last, oldest first. Withdrawn and
 * waitlisted teams sit out.
 */
export const playingTeams = (tx: Prisma.TransactionClient, eventId: string) =>
  tx.team.findMany({
    where: { eventId, status: { in: ["REGISTERED", "CHECKED_IN"] } },
    orderBy: [{ seed: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
  });

/** Seeds teams 1..N in the order given, in one statement since an event can have hundreds. */
export const writeSeeds = (tx: Prisma.TransactionClient, teamIds: string[]) =>
  tx.$executeRaw`
    UPDATE "Team" SET "seed" = v.seed::int, "updatedAt" = now() AT TIME ZONE 'UTC'
    FROM unnest(${teamIds}::text[]) WITH ORDINALITY AS v(id, seed)
    WHERE "Team"."id" = v.id AND "Team"."seed" IS DISTINCT FROM v.seed::int`;

/** The teams taking part, with their seeds settled on 1..N. */
export async function seedTeams(tx: Prisma.TransactionClient, eventId: string) {
  const teams = await playingTeams(tx, eventId);
  if (teams.some((t, i) => t.seed !== i + 1)) await writeSeeds(tx, teams.map((t) => t.id));
  return teams.map((t, i) => ({ id: t.id, name: t.name, seed: i + 1 }));
}
