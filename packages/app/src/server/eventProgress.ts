import type { Prisma } from "../generated/prisma/client";
import { stageProgress, type StageProgress } from "../lib/stageProgress";

/** How far each stage that has its teams has got, by stage id. */
export async function loadProgress(db: Prisma.TransactionClient, eventId: string): Promise<Record<string, StageProgress>> {
  const stages = await db.stage.findMany({
    where: { eventId, matches: { some: {} } },
    select: {
      id: true,
      type: true,
      pools: { select: { id: true, name: true, teams: { select: { teamId: true, seed: true, team: { select: { name: true } } } } } },
      matches: {
        orderBy: [{ bracketPosition: "asc" }, { createdAt: "asc" }],
        select: {
          poolId: true,
          bracketKey: true,
          status: true,
          team1Id: true,
          team2Id: true,
          team1: { select: { name: true } },
          team2: { select: { name: true } },
          winnerId: true,
          nextLoserMatchId: true,
          games: { orderBy: { gameNumber: "asc" }, select: { team1Score: true, team2Score: true, winnerId: true } },
        },
      },
    },
  });
  return Object.fromEntries(
    stages.map(({ id, type, pools, matches }) => {
      const names = new Map(matches.flatMap((m) => [[m.team1Id, m.team1?.name], [m.team2Id, m.team2?.name]] as const));
      const flow = { type, matches, pools: pools.map((p) => ({ id: p.id, name: p.name, teams: p.teams.map((t) => ({ teamId: t.teamId, seed: t.seed, name: t.team.name })) })) };
      return [id, stageProgress(flow, (teamId) => names.get(teamId) ?? "Unknown team")];
    })
  );
}
