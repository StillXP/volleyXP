import { TRPCError } from "@trpc/server";
import { z } from "zod";
import type { Prisma } from "../generated/prisma/client";
import { formattedTextMaxLength } from "@volleyxp/core";
import { byName } from "../lib/courts";
import { daysBetween, fromDay, toDay } from "../lib/days";
import { shiftMatches } from "./schedule";
import { loadPlay, loadTally } from "./eventPlay";
import { imageUrl, storesImages } from "./imageStorage";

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
  // Its matches move with its first day, at the same times.
  if (input.startDate && old.startDate) await shiftMatches(tx, { stage: { event: { tournamentId: id } } }, { days: daysBetween(toDay(old.startDate), input.startDate) });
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
      imagePath: true,
      status: true,
      startDate: true,
      endDate: true,
      owner: { select: { name: true } },
      location: { select: { id: true, name: true, address: true, notes: true, timeZone: true, courts: { select: { id: true, name: true, surface: true } } } },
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
  const inTournament = { tournamentId: id };
  const [tally, play, holding] = await Promise.all([loadTally(db, inTournament), loadPlay(db, inTournament), db.match.count({ where: venueMatches(id) })]);
  const { location, startDate, endDate, owner, events, courts, ...rest } = tournament;
  const used = new Set(courts.map((c) => c.courtId));
  const atVenue = (location?.courts ?? []).sort(byName);
  return {
    ...rest,
    image: imageUrl(tournament.imagePath),
    storesImages: storesImages(),
    host: owner.name,
    startDate: startDate && toDay(startDate),
    endDate: endDate && toDay(endDate),
    venue: location && { id: location.id, name: location.name, address: location.address, notes: location.notes, timeZone: location.timeZone },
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
      stages: stages.map((s) => ({ type: s.type, ...tally(s.id) })),
      ...play(event.id),
    })),
  };
}
