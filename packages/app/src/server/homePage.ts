import type { Prisma } from "../generated/prisma/client";
import { isPast } from "../lib/dashboard";
import { toDay } from "../lib/days";
import type { ListedTournament } from "../lib/homePage";
import { eventState, homeState } from "../lib/tournamentHome";
import { loadTally } from "./eventPlay";
import { imageUrl } from "./imageStorage";

/** Far more than there are. Past it, the oldest are left out. */
const MOST = 300;

/**
 * The tournaments anyone can see: not drafts, and not cancelled ones. The page searches
 * them itself, so they all come at once. Selects no owner and no names of players.
 */
export async function loadListed(db: Prisma.TransactionClient): Promise<ListedTournament[]> {
  const tournaments = await db.tournament.findMany({
    where: { status: { notIn: ["DRAFT", "CANCELLED"] } },
    orderBy: [{ startDate: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }],
    take: MOST,
    select: {
      id: true,
      name: true,
      imagePath: true,
      status: true,
      startDate: true,
      endDate: true,
      location: { select: { name: true } },
      events: {
        where: { status: { not: "DRAFT" } },
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true, status: true, entryCap: true, stages: { select: { id: true, type: true } } },
      },
    },
  });
  // Only an event that has started can be live or over, which its matches decide.
  const started = { status: "IN_PROGRESS" as const, tournament: { status: { notIn: ["DRAFT" as const, "CANCELLED" as const] } } };
  const [tally, playing, teams] = await Promise.all([
    loadTally(db, started),
    db.match.groupBy({ by: ["stageId"], where: { status: "IN_PROGRESS", stage: { event: started } }, _count: { _all: true } }),
    db.team.groupBy({ by: ["eventId"], where: { status: { in: ["REGISTERED", "CHECKED_IN"] }, event: { tournamentId: { in: tournaments.map((t) => t.id) } } }, _count: { _all: true } }),
  ]);
  const today = toDay(new Date());
  return tournaments.map(({ imagePath, status, location, ...t }) => {
    const events = t.events.map((e) => ({
      name: e.name,
      state: eventState(e.status, e.stages.map((s) => ({ ...s, ...tally(s.id) }))),
      entryCap: e.entryCap,
      teams: teams.find((c) => c.eventId === e.id)?._count._all ?? 0,
    }));
    const lastDay = t.endDate ?? t.startDate;
    const over = lastDay !== null && toDay(lastDay) < today;
    const state = homeState(status, events.map((e) => e.state), over);
    const stages = new Set(t.events.flatMap((e) => e.stages.map((s) => s.id)));
    return {
      id: t.id,
      name: t.name,
      image: imageUrl(imagePath),
      state,
      past: isPast(state, over),
      startDate: t.startDate && toDay(t.startDate),
      endDate: t.endDate && toDay(t.endDate),
      venue: location?.name ?? null,
      events,
      playing: playing.reduce((sum, p) => sum + (stages.has(p.stageId) ? p._count._all : 0), 0),
    };
  });
}
