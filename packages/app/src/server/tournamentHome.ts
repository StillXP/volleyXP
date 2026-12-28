import type { Prisma } from "../generated/prisma/client";
import { addDays, toDay } from "../lib/days";
import { eventFinished } from "../lib/eventSummary";
import { readMatchFormat, rulesFor } from "../lib/matchFormat";
import { readPayouts } from "../lib/payouts";
import { homeState, liveMatches, nextMatches, nowPlaying, stageTag, topPlaces, type EventState, type HomeStage } from "../lib/tournamentHome";
import { loadStages } from "./stageManage";

type Db = Prisma.TransactionClient;

/** The day a stage is played, once its tournament has dates. */
export const stageDay = (start: Date | null, event: { firstDay: number }, day: number) => start && addDays(toDay(start), event.firstDay + day - 2);

/**
 * Everything a tournament's public page shows: its published events, and never its drafts.
 * Selects only the fields it needs, with the owner's id and name and never an email.
 * Matches are read only for the stages being played and for the last stage of each event
 * that is over.
 */
export async function loadHome(db: Db, id: string) {
  const { startDate, endDate, events, ...tournament } = await db.tournament.findUniqueOrThrow({
    where: { id },
    select: {
      id: true,
      name: true,
      description: true,
      status: true,
      startDate: true,
      endDate: true,
      owner: { select: { id: true, name: true } },
      location: { select: { id: true, name: true, address: true, notes: true } },
      streams: { orderBy: { order: "asc" }, select: { name: true, url: true } },
      events: {
        where: { status: { not: "DRAFT" } },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          name: true,
          teamSize: true,
          entryCap: true,
          status: true,
          firstDay: true,
          bestOf: true,
          pointsToWin: true,
          pointsToWinLastGame: true,
          payouts: true,
          stages: { orderBy: { order: "asc" }, select: { id: true, name: true, type: true, day: true, matchFormat: true, _count: { select: { next: true } } } },
        },
      },
    },
  });
  const [counts, teams] = await Promise.all([
    db.match.groupBy({ by: ["stageId", "status"], where: { stage: { event: { tournamentId: id } } }, _count: { _all: true } }),
    db.team.groupBy({ by: ["eventId", "status"], where: { event: { tournamentId: id } }, _count: { _all: true } }),
  ]);
  const tally = (stageId: string, over: boolean) =>
    counts.filter((c) => c.stageId === stageId && (!over || c.status === "COMPLETED" || c.status === "CANCELLED")).reduce((sum, c) => sum + c._count._all, 0);
  const teamsWith = (eventId: string, ...statuses: string[]) =>
    teams.filter((t) => t.eventId === eventId && statuses.includes(t.status)).reduce((sum, t) => sum + t._count._all, 0);

  const rows = events.map((event) => {
    const stages = event.stages.map((s) => ({ ...s, matches: tally(s.id, false), done: tally(s.id, true) }));
    const states = { DRAFT: "published", PUBLISHED: "published", REGISTRATION: "open", SEEDING: "closed", IN_PROGRESS: "live", COMPLETED: "completed" } as const;
    const state: EventState = eventFinished({ status: event.status, stages }) ? "completed" : states[event.status];
    // The stages to read: what is being played, or the one that decided it.
    const last = stages.find((s) => s._count.next === 0);
    const read = state === "live" ? stages.filter((s) => s.done < s.matches) : state === "completed" && last ? [last] : [];
    return { event, stages, state, read };
  });
  const data = await loadStages(db, rows.flatMap(({ read }) => read.map((s) => s.id)));
  const loaded: HomeStage[] = rows.flatMap(({ event, read }) =>
    read.map(({ id, name, type, day }) => ({ id, name, type, tag: stageTag({ name, type }, event.stages), day: stageDay(startDate, event, day), event: { id: event.id, name: event.name }, data: data.get(id)! }))
  );
  const playing = loaded.filter((s) => rows.some((r) => r.state === "live" && r.event.id === s.event.id));

  const lastDay = endDate ?? startDate;
  return {
    ...tournament,
    startDate: startDate && toDay(startDate),
    endDate: endDate && toDay(endDate),
    state: homeState(tournament.status, rows.map((r) => r.state), lastDay !== null && toDay(lastDay) < toDay(new Date())),
    live: liveMatches(playing),
    next: nextMatches(playing),
    events: rows.map(({ event, stages, state }) => {
      const own = loaded.filter((s) => s.event.id === event.id);
      const sets = new Set(stages.map((s) => rulesFor(readMatchFormat(s.matchFormat), event, null).bestOf));
      return {
        id: event.id,
        name: event.name,
        teamSize: event.teamSize,
        entryCap: event.entryCap,
        payouts: readPayouts(event.payouts),
        state,
        stages: stages.map(({ type }) => ({ type })),
        pages: stages.filter((s) => s.matches > 0).map(({ id, name }) => ({ id, name })),
        // How long its matches are, when every stage plays the same.
        sets: sets.size === 1 ? [...sets][0]! : null,
        teams: teamsWith(event.id, "REGISTERED", "CHECKED_IN"),
        waiting: teamsWith(event.id, "WAITLISTED"),
        starts: startDate && addDays(toDay(startDate), event.firstDay - 1),
        now: state === "live" ? nowPlaying(own) : null,
        places: state === "completed" && own[0] ? topPlaces(own[0]) : [],
      };
    }),
  };
}
