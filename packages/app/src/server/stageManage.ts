import { TRPCError } from "@trpc/server";
import type { Prisma } from "../generated/prisma/client";
import { bracketPlace, readMatchFormat, rulesFor } from "../lib/matchFormat";
import { byPoolName } from "../lib/poolStandings";
import { playOrder, type StageData } from "../lib/stageView";
import { lockEvent } from "./registration";

const team = { select: { id: true, name: true, seed: true } } as const;

/** A stage's pools and matches, in the order they are played. Both are empty until it has its teams. */
export async function loadStage(db: Prisma.TransactionClient, stageId: string): Promise<StageData> {
  const { matchFormat, event, pools, matches } = await db.stage.findUniqueOrThrow({
    where: { id: stageId },
    select: {
      matchFormat: true,
      event: { select: { bestOf: true, pointsToWin: true, pointsToWinLastGame: true } },
      pools: { select: { id: true, name: true, teams: { select: { teamId: true, seed: true, team: { select: { name: true } } } } } },
      matches: {
        select: {
          id: true, poolId: true, bracketKey: true, bracketPosition: true, status: true, team1Id: true, team2Id: true, team1: team, team2: team,
          winnerId: true, nextLoserMatchId: true, scheduledTime: true, court: { select: { name: true } },
          games: { orderBy: { gameNumber: "asc" }, select: { gameNumber: true, team1Score: true, team2Score: true, winnerId: true } },
        },
      },
    },
  });
  const format = readMatchFormat(matchFormat);
  const keys = matches.map((m) => m.bracketKey);
  const inOrder = [...pools].sort(byPoolName);
  return {
    pools: inOrder.map((p) => ({ id: p.id, name: p.name, teams: p.teams.map((t) => ({ teamId: t.teamId, seed: t.seed, name: t.team.name })) })),
    matches: playOrder(matches, inOrder.map((p) => p.id)).map(({ bracketPosition: _position, ...m }) => ({ ...m, rules: rulesFor(format, event, bracketPlace(m.bracketKey, keys)) })),
  };
}

/** Renames a stage and sets its courts. No courts, or all of them, means it uses whatever the event has. */
export async function saveStageDetails(tx: Prisma.TransactionClient, { stageId, eventId, name, courtIds }: { stageId: string; eventId: string; name: string; courtIds: string[] }) {
  await lockEvent(tx, eventId);
  const allocated = (await tx.eventCourt.findMany({ where: { eventId }, select: { courtId: true } })).map((c) => c.courtId);
  const chosen = [...new Set(courtIds)];
  if (chosen.some((id) => !allocated.includes(id))) throw new TRPCError({ code: "BAD_REQUEST", message: "Courts must be ones this event uses" });
  await tx.stage.update({ where: { id: stageId }, data: { name }, select: { id: true } });
  await tx.stageCourt.deleteMany({ where: { stageId } });
  if (chosen.length < allocated.length) await tx.stageCourt.createMany({ data: chosen.map((courtId) => ({ stageId, eventId, courtId })) });
}
