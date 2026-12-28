import type { Prisma } from "../generated/prisma/client";
import { matchTitle } from "../lib/stageProgress";

type Db = Prisma.TransactionClient;

/** How many matches each stage has, and how many are over. */
export async function loadTally(db: Db, event: Prisma.EventWhereInput) {
  const counts = await db.match.groupBy({ by: ["stageId", "status"], where: { stage: { event } }, _count: { _all: true } });
  const sum = (stageId: string, over: boolean) =>
    counts.filter((c) => c.stageId === stageId && (!over || c.status === "COMPLETED" || c.status === "CANCELLED")).reduce((total, c) => total + c._count._all, 0);
  return (stageId: string) => ({ matches: sum(stageId, false), done: sum(stageId, true) });
}

/** Who won each event, and the match it is playing, such as "Losers final". */
export async function loadPlay(db: Db, event: Prisma.EventWhereInput) {
  const [finals, live] = await Promise.all([
    // The final of a bracket that feeds no other stage: it's the match nobody goes on from.
    db.match.findMany({
      where: { bracketKey: { not: null }, nextWinnerMatchId: null, status: "COMPLETED", stage: { event, next: { none: {} } } },
      orderBy: { stage: { order: "asc" } },
      select: { winner: { select: { name: true } }, stage: { select: { eventId: true } } },
    }),
    db.stage.findMany({
      where: { event, matches: { some: { status: "IN_PROGRESS" } } },
      orderBy: { order: "asc" },
      select: { eventId: true, type: true, pools: { select: { id: true, name: true } }, matches: { orderBy: { bracketPosition: "asc" }, select: { status: true, bracketKey: true, poolId: true, team1Id: true, team2Id: true } } },
    }),
  ]);
  return (eventId: string) => {
    const stage = live.find((s) => s.eventId === eventId);
    const match = stage?.matches.find((m) => m.status === "IN_PROGRESS");
    return {
      winner: finals.find((f) => f.stage.eventId === eventId)?.winner?.name ?? null,
      now: stage && match ? matchTitle(stage.type, match, stage.matches, stage.pools) : null,
    };
  };
}
