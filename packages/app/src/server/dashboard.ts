import type { Prisma } from "../generated/prisma/client";
import { byNextUp, isPast, type MyResult, type MyTournaments, type PlayingTeam, type RunTournament, type ToConfirm } from "../lib/dashboard";
import { addDays, toDay } from "../lib/days";
import { eventPlaces, teamRecord } from "../lib/eventPlaces";
import { matchTitle } from "../lib/stageProgress";
import { eventState, homeState } from "../lib/tournamentHome";
import { loadPlay, loadTally } from "./eventPlay";
import { loadIncoming } from "./stageFill";

type Db = Prisma.TransactionClient;

const passed = (first: Date | null, last: Date | null) => {
  const end = last ?? first;
  return end !== null && toDay(end) < toDay(new Date());
};

/** The days an event is played on, once its tournament has dates. */
const eventDays = (start: Date | null, e: { firstDay: number; days: number }) => ({
  startDate: start && addDays(toDay(start), e.firstDay - 1),
  endDate: start && addDays(toDay(start), e.firstDay + e.days - 2),
});

/** Everything on someone's own page but their results: what they run, and the teams they are on. */
export async function loadMine(db: Db, userId: string): Promise<MyTournaments> {
  const [run, teams] = await Promise.all([loadRun(db, userId), loadPlaying(db, userId)]);
  return { ...run, teams };
}

async function loadRun(db: Db, userId: string): Promise<Pick<MyTournaments, "running" | "past">> {
  const tournaments = await db.tournament.findMany({
    where: { ownerId: userId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      status: true,
      startDate: true,
      endDate: true,
      location: { select: { name: true } },
      events: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true, name: true, teamSize: true, entryCap: true, status: true, firstDay: true,
          stages: { orderBy: { order: "asc" }, select: { id: true, name: true, type: true, from: { select: { fromStageId: true } } } },
        },
      },
    },
  });
  if (tournaments.length === 0) return { running: [], past: [] };
  const mine = { tournament: { ownerId: userId } };
  const [tally, teams] = await Promise.all([loadTally(db, mine), db.team.groupBy({ by: ["eventId", "status"], where: { event: mine }, _count: { _all: true } })]);
  const teamsWith = (eventId: string, ...statuses: string[]) =>
    teams.filter((t) => t.eventId === eventId && statuses.includes(t.status)).reduce((sum, t) => sum + t._count._all, 0);

  const rows = tournaments.map((t) => {
    const events = t.events.map((e) => {
      const stages = e.stages.map((s) => ({ ...s, ...tally(s.id) }));
      return { ...e, stages, state: e.status === "DRAFT" ? ("draft" as const) : eventState(e.status, stages), teams: teamsWith(e.id, "REGISTERED", "CHECKED_IN"), waiting: teamsWith(e.id, "WAITLISTED") };
    });
    const over = passed(t.startDate, t.endDate);
    const state = t.status === "DRAFT" ? ("draft" as const) : homeState(t.status, events.flatMap((e) => (e.state === "draft" ? [] : [e.state])), over);
    return { ...t, startDate: t.startDate && toDay(t.startDate), endDate: t.endDate && toDay(t.endDate), events, state, past: isPast(state, over) };
  });

  const current = rows.filter((t) => !t.past);
  const play = await loadPlay(db, { id: { in: current.flatMap((t) => t.events.map((e) => e.id)) } });
  const running: RunTournament[] = [];
  for (const { id, name, state, startDate, endDate, location, events } of current) {
    const shown: RunTournament["events"] = [];
    for (const { stages, ...e } of events) {
      shown.push({
        ...e,
        ...play(e.id),
        stages: stages.map(({ type, matches, done }) => ({ type, matches, done })),
        confirm: e.state === "live" ? await toConfirm(db, stages) : null,
      });
    }
    running.push({ id, name, state, startDate, endDate, venue: location?.name ?? null, events: shown });
  }
  return {
    running: running.sort(byNextUp),
    past: rows
      .filter((t) => t.past)
      .sort((a, b) => (b.startDate ?? "").localeCompare(a.startDate ?? ""))
      .map((t) => ({ id: t.id, name: t.name, cancelled: t.state === "cancelled", startDate: t.startDate, endDate: t.endDate, events: t.events.length, teams: t.events.reduce((sum, e) => sum + e.teams, 0) })),
  };
}

/** The stages with no teams yet whose earlier stages are all over. */
async function toConfirm(db: Db, stages: { id: string; name: string; matches: number; done: number; from: { fromStageId: string }[] }[]): Promise<ToConfirm | null> {
  const over = (id: string) => stages.some((s) => s.id === id && s.matches > 0 && s.done === s.matches);
  const ready = stages.filter((s) => s.matches === 0 && s.from.length > 0 && s.from.every((f) => over(f.fromStageId)));
  const found: (ToConfirm & { sources: string[] })[] = [];
  for (const stage of ready) {
    const { filled, waitingFor, teams, problem } = await loadIncoming(db, stage.id);
    // A cancelled final leaves a bracket with nobody to send on, and nothing to confirm.
    if (!filled && waitingFor.length === 0) found.push({ stageId: stage.id, from: [], sources: stage.from.map((f) => f.fromStageId), teams: teams.length, problem: problem !== null });
  }
  if (found.length === 0) return null;
  return {
    stageId: found[0]!.stageId,
    from: stages.filter((s) => found.some((f) => f.sources.includes(s.id))).map((s) => s.name),
    teams: found.reduce((sum, f) => sum + f.teams, 0),
    problem: found.some((f) => f.problem),
  };
}

const teammates = (members: { userId: string; user: { name: string } }[], userId: string) => members.filter((m) => m.userId !== userId).map((m) => m.user.name);

async function loadPlaying(db: Db, userId: string): Promise<PlayingTeam[]> {
  const memberships = await db.teamMember.findMany({
    where: { userId, team: { status: { not: "WITHDRAWN" } }, event: { status: { not: "DRAFT" } } },
    select: {
      // Never an email or an invite code.
      team: { select: { id: true, name: true, status: true, members: { orderBy: [{ role: "asc" }, { id: "asc" }], select: { userId: true, user: { select: { name: true } } } } } },
      event: {
        select: {
          id: true, name: true, teamSize: true, status: true, firstDay: true, days: true,
          stages: { select: { id: true, type: true } },
          tournament: { select: { name: true, status: true, startDate: true, endDate: true, location: { select: { name: true } } } },
        },
      },
    },
  });
  if (memberships.length === 0) return [];
  const eventIds = memberships.map((m) => m.event.id);
  const tally = await loadTally(db, { id: { in: eventIds } });
  const current = memberships.flatMap(({ team, event }) => {
    const { tournament: t } = event;
    const state = eventState(event.status, event.stages.map((s) => ({ ...s, ...tally(s.id) })));
    const over = passed(t.startDate, t.endDate);
    const cancelled = t.status === "CANCELLED";
    // What is over is a result. What was called off shows until its day.
    if (state === "completed" || (over && state !== "live") || (cancelled && (over || !t.startDate))) return [];
    return [{ team, event, state: cancelled ? ("cancelled" as const) : team.status === "WAITLISTED" ? ("waiting" as const) : state === "live" ? ("live" as const) : ("registered" as const) }];
  });

  const having = (state: PlayingTeam["state"]) => current.filter((c) => c.state === state).map((c) => c.event.id);
  const [lines, stages] = await Promise.all([
    // In the order they get a spot, as registration.ts has it.
    db.team.findMany({ where: { eventId: { in: having("waiting") }, status: "WAITLISTED" }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, eventId: true } }),
    db.stage.findMany({
      where: { eventId: { in: having("live") }, matches: { some: {} } },
      orderBy: { order: "asc" },
      select: {
        eventId: true, type: true, pools: { select: { id: true, name: true } },
        matches: { orderBy: { bracketPosition: "asc" }, select: { status: true, poolId: true, bracketKey: true, team1Id: true, team2Id: true, winnerId: true, team1: { select: { name: true } }, team2: { select: { name: true } } } },
      },
    }),
  ]);

  return current
    .map(({ team, event, state }): PlayingTeam => {
      const own = stages.filter((s) => s.eventId === event.id);
      const matches = own.flatMap((stage) => stage.matches.filter((m) => m.team1Id === team.id || m.team2Id === team.id).map((match) => ({ stage, match })));
      const next = state === "live" ? (matches.find(({ match }) => match.status === "IN_PROGRESS") ?? matches.find(({ match }) => match.status === "SCHEDULED")) : undefined;
      const inLine = lines.filter((l) => l.eventId === event.id).findIndex((l) => l.id === team.id);
      return {
        id: team.id,
        name: team.name,
        state,
        line: state === "waiting" && inLine >= 0 ? inLine + 1 : null,
        players: team.members.length,
        teammates: teammates(team.members, userId),
        event: { id: event.id, name: event.name, teamSize: event.teamSize },
        tournament: event.tournament.name,
        ...eventDays(event.tournament.startDate, event),
        venue: event.tournament.location?.name ?? null,
        match: next
          ? {
              round: matchTitle(next.stage.type, next.match, next.stage.matches, next.stage.pools),
              opponent: (next.match.team1Id === team.id ? next.match.team2 : next.match.team1)?.name ?? null,
              live: next.match.status === "IN_PROGRESS",
            }
          : null,
        record: teamRecord(team.id, matches.map(({ match }) => match)),
      };
    })
    .sort(byNextUp);
}

/** How someone finished in every event that is over, latest first. */
export async function loadResults(db: Db, userId: string): Promise<MyResult[]> {
  const memberships = await db.teamMember.findMany({
    where: { userId, event: { status: { in: ["IN_PROGRESS", "COMPLETED"] } } },
    select: {
      teamId: true,
      team: { select: { members: { orderBy: [{ role: "asc" }, { id: "asc" }], select: { userId: true, user: { select: { name: true } } } } } },
      event: { select: { id: true, name: true, status: true, firstDay: true, days: true, stages: { select: { id: true, type: true } }, tournament: { select: { name: true, startDate: true } } } },
    },
  });
  if (memberships.length === 0) return [];
  const tally = await loadTally(db, { id: { in: memberships.map((m) => m.event.id) } });
  const over = memberships.filter(({ event }) => eventState(event.status, event.stages.map((s) => ({ ...s, ...tally(s.id) }))) === "completed");
  const stages = await db.stage.findMany({
    where: { eventId: { in: over.map((m) => m.event.id) } },
    orderBy: { order: "asc" },
    select: {
      id: true, eventId: true, type: true,
      next: { select: { place: true, toStageId: true } },
      pools: { select: { id: true, name: true, teams: { select: { teamId: true, seed: true, team: { select: { name: true } } } } } },
      matches: {
        select: {
          poolId: true, bracketKey: true, status: true, team1Id: true, team2Id: true, winnerId: true, nextLoserMatchId: true,
          games: { select: { team1Score: true, team2Score: true, winnerId: true } },
        },
      },
    },
  });
  return over
    .flatMap(({ teamId, team, event }): MyResult[] => {
      const own = stages
        .filter((s) => s.eventId === event.id)
        .map((s) => ({ ...s, pools: s.pools.map((p) => ({ ...p, teams: p.teams.map((t) => ({ teamId: t.teamId, seed: t.seed, name: t.team.name })) })) }));
      const places = eventPlaces(own);
      const place = places.get(teamId);
      // A team that withdrew or stayed on the waitlist never played.
      if (place === undefined) return [];
      return [{
        eventId: event.id,
        event: event.name,
        tournament: event.tournament.name,
        day: eventDays(event.tournament.startDate, event).startDate,
        teammates: teammates(team.members, userId),
        place,
        teams: places.size,
        record: teamRecord(teamId, own.flatMap((s) => s.matches)),
      }];
    })
    .sort((a, b) => (b.day ?? "").localeCompare(a.day ?? ""));
}
