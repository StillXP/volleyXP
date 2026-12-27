import type { Prisma } from "../generated/prisma/client";

/**
 * The event's teams in seed order (unseeded last, oldest first), with their seeds settled
 * on 1..N. Withdrawn and waitlisted teams sit out.
 */
export async function seedTeams(tx: Prisma.TransactionClient, eventId: string) {
  const teams = await tx.team.findMany({
    where: { eventId, status: { in: ["REGISTERED", "CHECKED_IN"] } },
    orderBy: [{ seed: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
  });
  if (teams.some((t, i) => t.seed !== i + 1)) {
    // One statement, since a big event would take a query for each team.
    const ids = teams.map((t) => t.id);
    await tx.$executeRaw`
      UPDATE "Team" SET "seed" = v.seed::int, "updatedAt" = now() AT TIME ZONE 'UTC'
      FROM unnest(${ids}::text[]) WITH ORDINALITY AS v(id, seed)
      WHERE "Team"."id" = v.id AND "Team"."seed" IS DISTINCT FROM v.seed::int`;
  }
  return teams.map((t, i) => ({ id: t.id, name: t.name, seed: i + 1 }));
}
