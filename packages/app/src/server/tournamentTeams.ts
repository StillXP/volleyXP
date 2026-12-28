import type { Prisma } from "../generated/prisma/client";
import { imageUrl } from "./imageStorage";
import { SHOWS_NAMES } from "../lib/tournamentTeams";

/**
 * Every team in a tournament's published events, and what the frame around its pages shows.
 * Names a team's players only where the page does, and never selects an email or an invite code.
 */
export async function loadTeams(db: Prisma.TransactionClient, id: string) {
  const { events, imagePath, ...tournament } = await db.tournament.findUniqueOrThrow({
    where: { id },
    select: {
      id: true,
      name: true,
      imagePath: true,
      status: true,
      owner: { select: { name: true } },
      events: {
        where: { status: { not: "DRAFT" } },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          name: true,
          status: true,
          teamSize: true,
          stages: { orderBy: { order: "asc" }, where: { matches: { some: {} } }, select: { id: true, name: true } },
          teams: {
            where: { status: { not: "WITHDRAWN" } },
            // The order they would be seeded in, as seeding.ts has it.
            orderBy: [{ seed: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
            // Captain first, then in the order they joined.
            select: { id: true, name: true, status: true, members: { orderBy: [{ role: "asc" }, { id: "asc" }], select: { user: { select: { name: true } } } } },
          },
        },
      },
    },
  });
  return {
    ...tournament,
    image: imageUrl(imagePath),
    events: events.map(({ stages, teams, ...e }) => {
      const rows = teams.map((t) => ({
        id: t.id,
        name: t.name,
        waiting: t.status === "WAITLISTED",
        players: t.members.length,
        names: e.teamSize <= SHOWS_NAMES ? t.members.map((m) => m.user.name) : [],
      }));
      return { ...e, pages: stages, teams: [...rows.filter((t) => !t.waiting), ...rows.filter((t) => t.waiting)] };
    }),
  };
}
