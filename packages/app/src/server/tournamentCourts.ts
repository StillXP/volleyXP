import { TRPCError } from "@trpc/server";
import { z } from "zod";
import type { Prisma } from "../generated/prisma/client";
import { byName, nextCourtNames } from "../lib/courts";
import { eventFinished } from "../lib/eventSummary";
import { venueMatches } from "./tournamentManage";

type Tx = Prisma.TransactionClient;

const conflict = (message: string) => new TRPCError({ code: "CONFLICT", message });
const badRequest = (message: string) => new TRPCError({ code: "BAD_REQUEST", message });

/** Holds the tournament's row until the transaction ends, so two saves take turns. */
export const lockTournament = (tx: Tx, id: string) => tx.$queryRaw`SELECT id FROM "Tournament" WHERE id = ${id} FOR UPDATE`;

/**
 * Takes every venue court but these out of the tournament, and so out of its events (whose
 * stages follow by cascade) and its streams.
 */
async function dropCourts(tx: Tx, tournamentId: string, keep: string[]) {
  await tx.eventCourt.deleteMany({
    where: { event: { tournamentId }, court: { locationId: { not: null } }, courtId: { notIn: keep } },
  });
  await tx.liveStream.updateMany({ where: { tournamentId, courtId: { notIn: keep } }, data: { courtId: null } });
  await tx.tournamentCourt.deleteMany({ where: { tournamentId, courtId: { notIn: keep } } });
}

/**
 * Moves the tournament to a venue, or to none. The new venue's courts all come with it,
 * and every event starts with all of them.
 */
export async function moveToVenue(tx: Tx, id: string, locationId: string | null) {
  await lockTournament(tx, id);
  const before = await tx.tournament.findUniqueOrThrow({ where: { id } });
  // Choosing the same venue again keeps the courts as they are.
  if (before.locationId === locationId) return before;
  if ((await tx.match.count({ where: venueMatches(id) })) > 0) throw conflict("Matches have started or have courts, so the venue can't change");

  await dropCourts(tx, id, []);
  const tournament = await tx.tournament.update({ where: { id }, data: { locationId } });
  if (locationId) {
    const courts = await tx.court.findMany({ where: { locationId }, select: { id: true } });
    await tx.tournamentCourt.createMany({ data: courts.map((c) => ({ tournamentId: id, courtId: c.id })) });
    const events = await tx.event.findMany({ where: { tournamentId: id }, select: { id: true } });
    await tx.eventCourt.createMany({ data: events.flatMap((e) => courts.map((c) => ({ eventId: e.id, courtId: c.id }))) });
  }
  return tournament;
}

const courtIds = z.array(z.string()).max(200);
export const courtPlanInput = z.object({
  id: z.string(),
  // The venue's courts the tournament uses. One left out stays at the venue.
  courtIds,
  // Which of those each event uses. An event left out keeps the ones that remain.
  events: z
    .array(z.object({
      eventId: z.string(),
      courtIds,
      // Puts back which of those its stages used, when undoing. Stages left out stay as they are.
      stageCourts: z.array(z.object({ stageId: z.string(), courtIds })).max(32).optional(),
    }))
    .max(200)
    .default([]),
});

/** Saves which courts the tournament uses, and which of them each event does, all at once. */
export async function saveCourtPlan(tx: Tx, input: z.infer<typeof courtPlanInput>) {
  const { id } = input;
  await lockTournament(tx, id);
  const used = [...new Set(input.courtIds)];
  const { locationId } = await tx.tournament.findUniqueOrThrow({ where: { id }, select: { locationId: true } });
  const atVenue = locationId ? await tx.court.count({ where: { id: { in: used }, locationId } }) : 0;
  if (atVenue !== used.length) throw badRequest("Courts must be at the tournament's venue");
  const eventIds = input.events.map((e) => e.eventId);
  const own = eventIds.length > 0 ? await tx.event.count({ where: { id: { in: eventIds }, tournamentId: id } }) : 0;
  if (own !== eventIds.length) throw badRequest("Events must be this tournament's");
  if (input.events.some((e) => e.courtIds.some((c) => !used.includes(c)))) throw badRequest("Events can only use the tournament's courts");

  // A court that has matches can't be taken from them.
  const fixed = { locationId: { not: null } };
  const inUse = await tx.match.count({
    where: {
      court: fixed,
      OR: [
        { stage: { event: { tournamentId: id } }, courtId: { notIn: used } },
        ...input.events.map((e) => ({ stage: { eventId: e.eventId }, courtId: { notIn: e.courtIds } })),
      ],
    },
  });
  if (inUse > 0) throw conflict("Some courts being removed have matches assigned");

  await dropCourts(tx, id, used);
  await tx.tournamentCourt.createMany({ data: used.map((courtId) => ({ tournamentId: id, courtId })), skipDuplicates: true });
  for (const e of input.events) await tx.eventCourt.deleteMany({ where: { eventId: e.eventId, court: fixed, courtId: { notIn: e.courtIds } } });
  await tx.eventCourt.createMany({
    data: input.events.flatMap((e) => [...new Set(e.courtIds)].map((courtId) => ({ eventId: e.eventId, courtId }))),
    skipDuplicates: true,
  });
  for (const { eventId, courtIds: allowed, stageCourts } of input.events) {
    if (!stageCourts?.length) continue;
    // A stage deleted since then has nothing to put back.
    const stages = new Set((await tx.stage.findMany({ where: { eventId }, select: { id: true } })).map((s) => s.id));
    const rows = stageCourts.filter((s) => stages.has(s.stageId)).flatMap((s) => s.courtIds.filter((c) => allowed.includes(c)).map((courtId) => ({ stageId: s.stageId, eventId, courtId })));
    await tx.stageCourt.deleteMany({ where: { stageId: { in: rows.map((r) => r.stageId) } } });
    await tx.stageCourt.createMany({ data: rows, skipDuplicates: true });
  }
}

export const addCourtsInput = z.object({
  id: z.string(),
  count: z.number().int().min(1).max(64),
  // The name before the number: "Court" adds "Court 1", "Court 2" and so on.
  name: z.string().trim().min(1).max(40),
  surface: z.string().trim().min(1).max(40).nullable().default(null),
  // Lets every event that isn't finished use them.
  forEvents: z.boolean().default(true),
});

/** Adds courts to the tournament's venue, numbered on from the ones it has, and uses them here. */
export async function addCourts(tx: Tx, input: z.infer<typeof addCourtsInput>) {
  await lockTournament(tx, input.id);
  const { locationId } = await tx.tournament.findUniqueOrThrow({ where: { id: input.id }, select: { locationId: true } });
  if (!locationId) throw badRequest("Choose a venue first, since courts are saved with it");
  // The venue may be shared with another tournament adding courts now.
  await tx.$queryRaw`SELECT id FROM "Location" WHERE id = ${locationId} FOR UPDATE`;
  const taken = await tx.court.findMany({ where: { locationId }, select: { name: true } });
  if (taken.length + input.count > 200) throw badRequest("A venue can have 200 courts at most");
  const names = nextCourtNames(taken.map((c) => c.name), input.name, input.count);
  const courts = await tx.court.createManyAndReturn({ data: names.map((name) => ({ name, surface: input.surface, locationId })), select: { id: true, name: true } });
  await tx.tournamentCourt.createMany({ data: courts.map((c) => ({ tournamentId: input.id, courtId: c.id })) });
  if (input.forEvents) {
    const events = await tx.event.findMany({
      where: { tournamentId: input.id },
      select: { id: true, status: true, stages: { select: { matches: { select: { status: true } } } } },
    });
    const open = events.filter(
      (e) =>
        !eventFinished({
          status: e.status,
          stages: e.stages.map((s) => ({
            type: "POOL_PLAY",
            matches: s.matches.length,
            done: s.matches.filter((m) => m.status === "COMPLETED" || m.status === "CANCELLED").length,
          })),
        })
    );
    await tx.eventCourt.createMany({ data: open.flatMap((e) => courts.map((c) => ({ eventId: e.id, courtId: c.id }))) });
  }
  return courts.sort(byName);
}
