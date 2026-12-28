import { TRPCError } from "@trpc/server";
import { z } from "zod";
import type { Prisma } from "../generated/prisma/client";
import { formattedTextMaxLength } from "@volleyxp/core";
import { byName } from "../lib/courts";
import { daysBetween, fromDay, toDay } from "../lib/days";
import { matchTitle } from "../lib/stageProgress";

type Tx = Prisma.TransactionClient;

const badRequest = (message: string) => new TRPCError({ code: "BAD_REQUEST", message });

export const tournamentName = z.string().trim().min(1).max(100);
export const day = z.iso.date();
const maxDays = 31; // as many as an event can run

/** Refuses a last day before the first, and a tournament longer than an event can cover. */
export function assertDates(first: string | null, last: string | null) {
  if (!first && last) throw badRequest("Choose the first day too");
  if (!first || !last) return;
  if (last < first) throw badRequest("The last day can't be before the first");
  if (daysBetween(first, last) >= maxDays) throw badRequest(`A tournament can run ${maxDays} days at most`);
}

export const updateInput = z.object({
  id: z.string(),
  name: tournamentName.optional(),
  // Null clears it.
  startDate: day.nullable().optional(),
  endDate: day.nullable().optional(),
  description: z.string().max(formattedTextMaxLength).nullable().optional(),
});

/** Saves the fields that were sent. Dates are checked with the one that wasn't. */
export async function updateTournament(tx: Tx, { id, ...input }: z.infer<typeof updateInput>) {
  await tx.$queryRaw`SELECT id FROM "Tournament" WHERE id = ${id} FOR UPDATE`;
  const old = await tx.tournament.findUniqueOrThrow({ where: { id }, select: { startDate: true, endDate: true } });
  const pick = (sent: string | null | undefined, stored: Date | null) => (sent === undefined ? stored && toDay(stored) : sent);
  if (input.startDate !== undefined || input.endDate !== undefined) assertDates(pick(input.startDate, old.startDate), pick(input.endDate, old.endDate));
  const date = (sent: string | null | undefined) => (sent ? fromDay(sent) : sent);
  await tx.tournament.update({
    where: { id },
    data: {
      name: input.name,
      startDate: date(input.startDate),
      endDate: date(input.endDate),
      // Clearing it stores nothing rather than an empty string.
      description: input.description === undefined ? undefined : input.description?.trim() || null,
    },
    select: { id: true },
  });
}

/** Matches that hold the tournament to its venue: started, or on one of its courts. */
export const venueMatches = (tournamentId: string) =>
  ({
    stage: { event: { tournamentId } },
    OR: [{ status: { in: ["IN_PROGRESS", "COMPLETED"] } }, { games: { some: {} } }, { court: { locationId: { not: null } } }],
  }) satisfies Prisma.MatchWhereInput;

/** Everything the organizer's pages for one tournament show. */
export async function loadManaged(db: Tx, id: string) {
  const tournament = await db.tournament.findUniqueOrThrow({
    where: { id },
    select: {
      id: true,
      name: true,
      description: true,
      status: true,
      startDate: true,
      endDate: true,
      owner: { select: { name: true } },
      location: { select: { id: true, name: true, address: true, notes: true, courts: { select: { id: true, name: true, surface: true } } } },
      courts: { select: { courtId: true } },
      streams: { orderBy: { order: "asc" }, select: { name: true, url: true, courtId: true } },
      events: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          name: true,
          teamSize: true,
          entryCap: true,
          status: true,
          firstDay: true,
          days: true,
          courts: { where: { court: { locationId: { not: null } } }, select: { courtId: true } },
          stages: { orderBy: { order: "asc" }, select: { id: true, type: true, courts: { select: { courtId: true } } } },
          _count: { select: { teams: { where: { status: { in: ["REGISTERED", "CHECKED_IN"] } } } } },
        },
      },
    },
  });
  const inTournament = { stage: { event: { tournamentId: id } } };
  const [counts, finals, holding] = await Promise.all([
    db.match.groupBy({ by: ["stageId", "status"], where: inTournament, _count: { _all: true } }),
    // The final of a bracket that feeds no other stage: it's the match nobody goes on from.
    db.match.findMany({
      where: { bracketKey: { not: null }, nextWinnerMatchId: null, status: "COMPLETED", stage: { event: { tournamentId: id }, next: { none: {} } } },
      orderBy: { stage: { order: "asc" } },
      select: { winner: { select: { name: true } }, stage: { select: { eventId: true } } },
    }),
    db.match.count({ where: venueMatches(id) }),
  ]);
  // The stages with a match on, to name one for each event.
  const live = await db.stage.findMany({
    where: { event: { tournamentId: id }, matches: { some: { status: "IN_PROGRESS" } } },
    orderBy: { order: "asc" },
    select: { eventId: true, type: true, pools: { select: { id: true, name: true } }, matches: { orderBy: { bracketPosition: "asc" }, select: { status: true, bracketKey: true, poolId: true, team1Id: true, team2Id: true } } },
  });
  const nowIn = (eventId: string) => {
    const stage = live.find((s) => s.eventId === eventId);
    const match = stage?.matches.find((m) => m.status === "IN_PROGRESS");
    return stage && match ? matchTitle(stage.type, match, stage.matches, stage.pools) : null;
  };
  const tally = (stageId: string, over: boolean) =>
    counts
      .filter((c) => c.stageId === stageId && (!over || c.status === "COMPLETED" || c.status === "CANCELLED"))
      .reduce((sum, c) => sum + c._count._all, 0);
  const { location, startDate, endDate, owner, events, courts, ...rest } = tournament;
  const used = new Set(courts.map((c) => c.courtId));
  const atVenue = (location?.courts ?? []).sort(byName);
  return {
    ...rest,
    host: owner.name,
    startDate: startDate && toDay(startDate),
    endDate: endDate && toDay(endDate),
    venue: location && { id: location.id, name: location.name, address: location.address, notes: location.notes },
    // The venue's courts this tournament uses, and the ones it doesn't.
    courts: atVenue.filter((c) => used.has(c.id)),
    spareCourts: atVenue.filter((c) => !used.has(c.id)),
    venueLocked: holding > 0,
    events: events.map(({ _count, stages, courts: eventCourts, ...event }) => ({
      ...event,
      courtIds: eventCourts.map((c) => c.courtId),
      // Only the stages that don't use all of them
      stageCourts: stages.filter((s) => s.courts.length > 0).map((s) => ({ stageId: s.id, courtIds: s.courts.map((c) => c.courtId) })),
      teams: _count.teams,
      stages: stages.map((s) => ({ type: s.type, matches: tally(s.id, false), done: tally(s.id, true) })),
      winner: finals.find((f) => f.stage.eventId === event.id)?.winner?.name ?? null,
      now: nowIn(event.id),
    })),
  };
}
