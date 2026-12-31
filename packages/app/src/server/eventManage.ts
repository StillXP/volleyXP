import type { Prisma } from "../generated/prisma/client";
import { byName } from "../lib/courts";
import { toDay } from "../lib/days";
import { readPayouts } from "../lib/payouts";
import { imageUrl } from "./imageStorage";
import { scheduleProblem } from "./schedule";

/** Everything the organizer's pages for one event show, apart from its teams and format. */
export async function loadManagedEvent(db: Prisma.TransactionClient, id: string) {
  const event = await db.event.findUniqueOrThrow({
    where: { id },
    select: {
      id: true,
      name: true,
      description: true,
      status: true,
      teamSize: true,
      entryCap: true,
      firstDay: true,
      days: true,
      payouts: true,
      courts: { select: { court: { select: { id: true, name: true } } } },
      tournament: { select: { id: true, name: true, imagePath: true, startDate: true, endDate: true, location: { select: { timeZone: true } }, owner: { select: { name: true } } } },
      stages: { orderBy: { order: "asc" }, select: { id: true, name: true, type: true, _count: { select: { matches: true, pools: true } } } },
    },
  });
  const over = await db.match.groupBy({ by: ["stageId"], where: { stage: { eventId: id }, status: { in: ["COMPLETED", "CANCELLED"] } }, _count: { _all: true } });
  const { tournament, stages, payouts, courts, ...rest } = event;
  const day = (date: Date | null) => date && toDay(date);
  return {
    ...rest,
    payouts: readPayouts(payouts),
    courts: courts.map((c) => c.court).sort(byName),
    // Why its matches can't have courts and times yet, if they can't
    scheduleProblem: scheduleProblem({ venue: !!tournament.location, start: !!tournament.startDate, courts: courts.length }),
    timeZone: tournament.location?.timeZone ?? null,
    // The first matches were made from the teams, their seeds and the format, which are fixed from then on.
    locked: stages.some((s) => s._count.matches > 0 || s._count.pools > 0),
    stages: stages.map((s) => ({ id: s.id, name: s.name, type: s.type, matches: s._count.matches, done: over.find((o) => o.stageId === s.id)?._count._all ?? 0 })),
    tournament: { id: tournament.id, name: tournament.name, image: imageUrl(tournament.imagePath), host: tournament.owner.name, startDate: day(tournament.startDate), endDate: day(tournament.endDate) },
  };
}
