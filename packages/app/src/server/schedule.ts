import { TRPCError } from "@trpc/server";
import { z } from "zod";
import type { Prisma } from "../generated/prisma/client";
import { playOrder } from "../lib/stageView";
import { planSchedule, type Slot, type Span } from "../lib/planSchedule";
import { byPoolName } from "../lib/poolStandings";
import { clockAt, clockText, daysAfter, isTimeZone, momentAt, sameClock } from "../lib/venueTime";
import { byName } from "../lib/courts";
import { stageDay } from "./stageDay";

// Courts and start times for a stage's matches. The organizer says when the first one starts
// and how long each gets, and can then move any of them.

type Tx = Prisma.TransactionClient;

const badRequest = (message: string) => new TRPCError({ code: "BAD_REQUEST", message });
const conflict = (message: string) => new TRPCError({ code: "CONFLICT", message });
const MINUTE = 60_000;
/** How long a match is taken to last when its stage doesn't say. */
const USUAL_MINUTES = 45;

export const timeZoneInput = z.string().max(64).refine(isTimeZone, "Unknown time zone");
export const minuteInput = z.number().int().min(0).max(1439);
export const scheduleInput = z.object({ start: minuteInput, minutes: z.number().int().min(5).max(480) });
export type StageSchedule = z.infer<typeof scheduleInput>;

/** Where a match was, for Undo to put it back. */
export const slotInput = z.object({ matchId: z.string(), courtId: z.string().nullable(), time: z.iso.datetime().nullable(), movedByHand: z.boolean() });
export type SavedSlot = z.infer<typeof slotInput>;
export const slotsInput = z.array(slotInput).max(1000);

/** What an event is missing before its matches can have courts and times. */
export function scheduleProblem({ venue, start, courts }: { venue: boolean; start: boolean; courts: number }): string | null {
  if (!venue) return "Choose the tournament’s venue to give matches a court and time.";
  if (!start) return "Set the tournament’s dates to give matches a court and time.";
  return courts === 0 ? "Give this event a court to schedule its matches." : null;
}

/** The venue's time zone. The first schedule there sets it, from the organizer's own clock. */
async function venueZone(tx: Tx, venue: { id: string; timeZone: string | null }, own: string | undefined): Promise<string> {
  if (venue.timeZone) return venue.timeZone;
  if (!own) throw badRequest("Set the venue's time zone first");
  await tx.location.updateMany({ where: { id: venue.id, timeZone: null }, data: { timeZone: own } });
  return own;
}

const slotSelect = { id: true, courtId: true, scheduledTime: true, movedByHand: true } as const;
type StoredSlot = Prisma.MatchGetPayload<{ select: typeof slotSelect }>;
const saved = (m: StoredSlot): SavedSlot => ({ matchId: m.id, courtId: m.courtId, time: m.scheduledTime?.toISOString() ?? null, movedByHand: m.movedByHand });

/** Writes many matches' courts and times at once. */
async function writeSlots(tx: Tx, slots: SavedSlot[]) {
  if (slots.length === 0) return;
  await tx.$executeRaw`
    UPDATE "Match" m
    SET "courtId" = v."courtId", "scheduledTime" = v."time" AT TIME ZONE 'UTC', "movedByHand" = v."movedByHand", "updatedAt" = now() AT TIME ZONE 'UTC'
    FROM jsonb_to_recordset(${JSON.stringify(slots)}::jsonb) AS v("matchId" text, "courtId" text, "time" timestamptz, "movedByHand" boolean)
    WHERE m.id = v."matchId"`;
}

const stageSelect = {
  id: true,
  day: true,
  firstMatchMinute: true,
  matchMinutes: true,
  courts: { select: { courtId: true } },
  pools: { select: { id: true, name: true } },
  event: {
    select: {
      firstDay: true,
      courts: { select: { court: { select: { id: true, name: true } } } },
      tournament: { select: { startDate: true, location: { select: { id: true, timeZone: true } } } },
    },
  },
  matches: {
    select: {
      ...slotSelect, poolId: true, bracketKey: true, bracketPosition: true, status: true, team1Id: true, team2Id: true, nextWinnerMatchId: true, nextLoserMatchId: true,
    },
  },
} as const satisfies Prisma.StageSelect;

const loadPlanned = (tx: Tx, stageId: string) => tx.stage.findUniqueOrThrow({ where: { id: stageId }, select: stageSelect });
type PlannedStage = Awaited<ReturnType<typeof loadPlanned>>;

const problemOf = ({ event: { tournament, courts } }: PlannedStage) => scheduleProblem({ venue: !!tournament.location, start: !!tournament.startDate, courts: courts.length });

/** When these courts are taken by other stages' matches, here or in another tournament at the venue. One that is over has left its court. */
async function busyCourts(tx: Tx, stageId: string, courtIds: string[], around: number): Promise<Map<string, Span[]>> {
  const others = await tx.match.findMany({
    where: {
      stageId: { not: stageId },
      courtId: { in: courtIds },
      status: { in: ["SCHEDULED", "IN_PROGRESS"] },
      scheduledTime: { gte: new Date(around - 24 * 60 * MINUTE), lte: new Date(around + 72 * 60 * MINUTE) },
    },
    select: { courtId: true, scheduledTime: true, stage: { select: { matchMinutes: true } } },
  });
  const busy = new Map<string, Span[]>();
  for (const m of others) {
    const start = m.scheduledTime!.getTime();
    busy.set(m.courtId!, [...(busy.get(m.courtId!) ?? []), { start, end: start + (m.stage.matchMinutes ?? USUAL_MINUTES) * MINUTE }]);
  }
  return busy;
}

/**
 * Works out a court and time for each of a stage's matches. One that has started, or that
 * the organizer moved, stays where it is, and no other goes before the last to start.
 */
async function planStage(tx: Tx, stage: PlannedStage, schedule: StageSchedule, zone: string, courtIds?: string[]) {
  const all = stage.event.courts.map((c) => c.court).sort(byName).map((c) => c.id);
  const chosen = courtIds ?? stage.courts.map((c) => c.courtId);
  const own = chosen.length > 0 ? all.filter((id) => chosen.includes(id)) : all;
  const day = stageDay(stage.event.tournament.startDate, stage.event, stage.day)!;
  const matches = playOrder(stage.matches.filter((m) => m.status !== "CANCELLED"), [...stage.pools].sort(byPoolName).map((p) => p.id));
  const begun = matches.filter((m) => m.status !== "SCHEDULED");
  const open = matches.filter((m) => m.status === "SCHEDULED" && !(m.movedByHand && m.courtId && m.scheduledTime));
  const first = momentAt(day, schedule.start, zone).getTime();
  const start = Math.max(first, ...begun.flatMap((m) => m.scheduledTime?.getTime() ?? []));
  const fixed = new Map<string, Slot>(matches.flatMap((m) => (open.includes(m) || !m.courtId || !m.scheduledTime ? [] : [[m.id, { courtId: m.courtId, start: m.scheduledTime.getTime() }] as const])));
  const after = new Map<string, string[]>();
  for (const m of matches) for (const to of [m.nextWinnerMatchId, m.nextLoserMatchId]) if (to) after.set(to, [...(after.get(to) ?? []), m.id]);
  const busy = await busyCourts(tx, stage.id, own, start);
  // A match that started without a time has nowhere to be planned around.
  const planned = planSchedule({
    matches: matches.filter((m) => open.includes(m) || fixed.has(m.id)).map((m) => ({ id: m.id, poolId: m.poolId, teamIds: [m.team1Id, m.team2Id].filter((id) => id !== null), after: after.get(m.id) ?? [] })),
    courtIds: own, start, length: schedule.minutes * MINUTE, fixed, busy,
  });
  return { day, open: open.map((m) => ({ id: m.id, ...planned.get(m.id)! })), moved: matches.filter((m) => m.status === "SCHEDULED").length - open.length, shared: busy.size > 0 };
}

/** What saving a schedule would do, or null when there is nothing to schedule yet. */
export async function previewSchedule(tx: Tx, input: { stageId: string; courtIds: string[]; schedule: StageSchedule; timeZone: string }) {
  const stage = await loadPlanned(tx, input.stageId);
  if (stage.matches.length === 0 || problemOf(stage)) return null;
  const zone = stage.event.tournament.location!.timeZone ?? input.timeZone;
  const { day, open, moved, shared } = await planStage(tx, stage, input.schedule, zone, input.courtIds);
  if (open.length === 0) return { matches: 0, courts: 0, from: null, to: null, moved, shared };
  const starts = open.map((m) => m.start);
  const at = (time: number) => {
    const date = new Date(time);
    return { minute: clockAt(date, zone).minute, later: daysAfter(day, date, zone) };
  };
  return { matches: open.length, courts: new Set(open.map((m) => m.courtId)).size, from: at(Math.min(...starts)), to: at(Math.max(...starts) + input.schedule.minutes * MINUTE), moved, shared };
}

/** Gives a stage's matches their courts and times, from the schedule it has. Without one, or before its matches are made, it does nothing. */
export async function scheduleStage(tx: Tx, stageId: string) {
  const stage = await loadPlanned(tx, stageId);
  const zone = stage.event.tournament.location?.timeZone;
  if (stage.firstMatchMinute === null || stage.matchMinutes === null || stage.matches.length === 0 || problemOf(stage) || !zone) return;
  const { open } = await planStage(tx, stage, { start: stage.firstMatchMinute, minutes: stage.matchMinutes }, zone);
  await writeSlots(tx, open.map((m) => ({ matchId: m.id, courtId: m.courtId, time: new Date(m.start).toISOString(), movedByHand: false })));
}

/** Where each of a stage's matches still to start is now. */
export const stageSlots = async (tx: Tx, stageId: string) => (await tx.match.findMany({ where: { stageId, status: "SCHEDULED" }, select: slotSelect })).map(saved);

/** Saves a stage's schedule, or takes it away with null. The caller then schedules its matches again. */
export async function saveSchedule(tx: Tx, stageId: string, schedule: StageSchedule | null, timeZone: string | undefined) {
  if (schedule) {
    const stage = await loadPlanned(tx, stageId);
    const problem = problemOf(stage);
    if (problem) throw badRequest(problem.replace(/\.$/, ""));
    await venueZone(tx, stage.event.tournament.location!, timeZone);
  } else {
    await tx.match.updateMany({ where: { stageId, status: "SCHEDULED" }, data: { courtId: null, scheduledTime: null, movedByHand: false } });
  }
  await tx.stage.update({ where: { id: stageId }, data: { firstMatchMinute: schedule?.start ?? null, matchMinutes: schedule?.minutes ?? null }, select: { id: true } });
}

/** Puts matches back where they were. One that has started since stays, and so does one whose court the event no longer has. */
export async function restoreSlots(tx: Tx, tournamentId: string, slots: SavedSlot[]) {
  const matches = await tx.match.findMany({
    where: { id: { in: slots.map((s) => s.matchId) }, status: "SCHEDULED", stage: { event: { tournamentId } } },
    select: { id: true, stage: { select: { event: { select: { courts: { select: { courtId: true } } } } } } },
  });
  const courts = new Map(matches.map((m) => [m.id, m.stage.event.courts.map((c) => c.courtId)]));
  await writeSlots(tx, slots.filter((s) => courts.has(s.matchId) && (s.courtId === null || courts.get(s.matchId)!.includes(s.courtId))));
}

/** Keeps matches at the same time by the clock when their days or their venue's time zone change. */
export async function shiftMatches(tx: Tx, where: Prisma.MatchWhereInput, change: { days?: number; from?: string | null; to?: string }) {
  if (!change.days && (change.from === undefined || change.from === change.to)) return;
  const matches = await tx.match.findMany({ where: { ...where, scheduledTime: { not: null } }, select: { ...slotSelect, stage: { select: { event: { select: { tournament: { select: { location: { select: { timeZone: true } } } } } } } } } });
  await writeSlots(tx, matches.flatMap((m) => {
    const from = change.from ?? m.stage.event.tournament.location?.timeZone;
    return from ? [{ ...saved(m), time: sameClock(m.scheduledTime!, from, change.to ?? from, change.days).toISOString() }] : [];
  }));
}

// ---------------------------------------------------------------------------
// Moving one match
// ---------------------------------------------------------------------------

export const moveInput = z.object({
  matchId: z.string(),
  courtId: z.string(),
  // Minutes after midnight, on the day it is on
  minute: minuteInput,
  // Moves the matches after it on the same court by as much
  moveLater: z.boolean(),
  timeZone: timeZoneInput,
});

const movedSelect = {
  ...slotSelect, status: true, team1Id: true, team2Id: true, nextWinnerMatchId: true, nextLoserMatchId: true, stageId: true,
  team1: { select: { name: true } }, team2: { select: { name: true } }, stage: { select: { matchMinutes: true, event: { select: { tournamentId: true } } } },
} as const satisfies Prisma.MatchSelect;
type MovedMatch = Prisma.MatchGetPayload<{ select: typeof movedSelect }>;

/** Works out a move: every match that changes, and what it would run into. */
async function planMove(tx: Tx, input: z.infer<typeof moveInput>, zone: string) {
  const match = await tx.match.findUniqueOrThrow({
    where: { id: input.matchId },
    select: { ...movedSelect, stage: { select: { ...movedSelect.stage.select, day: true, event: { select: { tournamentId: true, firstDay: true, courts: { select: { court: { select: { id: true, name: true } } } }, tournament: { select: { startDate: true } } } } } } },
  });
  if (match.status !== "SCHEDULED") throw conflict("This match has started, so its court and time can't change");
  const court = match.stage.event.courts.find((c) => c.court.id === input.courtId)?.court;
  if (!court) throw badRequest("Court must be one this event uses");
  const day = match.scheduledTime ? clockAt(match.scheduledTime, zone).day : stageDay(match.stage.event.tournament.startDate, match.stage.event, match.stage.day);
  if (!day) throw badRequest("Set the tournament's dates first");
  const time = momentAt(day, input.minute, zone).getTime();
  const { tournamentId } = match.stage.event;

  // What it could run into: anything on that court, and the rest of the tournament for its teams.
  const others = await tx.match.findMany({
    where: {
      id: { not: match.id },
      status: { in: ["SCHEDULED", "IN_PROGRESS"] },
      scheduledTime: { gte: new Date(time - 36 * 60 * MINUTE), lte: new Date(time + 36 * 60 * MINUTE) },
      OR: [{ courtId: court.id }, { stage: { event: { tournamentId } } }],
    },
    orderBy: { scheduledTime: "asc" },
    select: movedSelect,
  });
  const by = match.scheduledTime ? time - match.scheduledTime.getTime() : 0;
  const later = input.moveLater && by !== 0 && match.courtId === court.id
    ? others.filter((m) => m.courtId === court.id && m.status === "SCHEDULED" && m.stage.event.tournamentId === tournamentId && m.scheduledTime! >= match.scheduledTime! && clockAt(m.scheduledTime!, zone).day === day)
    : [];

  type Placed = { match: MovedMatch; courtId: string | null; start: number; end: number };
  const place = (m: MovedMatch, courtId: string | null, start: number): Placed => ({ match: m, courtId, start, end: start + (m.stage.matchMinutes ?? USUAL_MINUTES) * MINUTE });
  const before = others.map((m) => place(m, m.courtId, m.scheduledTime!.getTime()));
  const now = before.map((p) => (later.includes(p.match) ? place(p.match, p.courtId, p.start + by) : p));
  const own = place(match, court.id, time);
  const overlap = (a: Placed, b: Placed) => a.start < b.end && b.start < a.end;
  const feeds = (a: Placed, b: Placed) => a.match.nextWinnerMatchId === b.match.id || a.match.nextLoserMatchId === b.match.id;
  const shares = (a: Placed, b: Placed) => [a.match.team1Id, a.match.team2Id].find((id) => id !== null && (id === b.match.team1Id || id === b.match.team2Id));
  const clash = (a: Placed, b: Placed) => a.match.id !== b.match.id && ((overlap(a, b) && (a.courtId === b.courtId || !!shares(a, b))) || (feeds(a, b) && a.end > b.start) || (feeds(b, a) && b.end > a.start));

  const text = (at: number) => clockText(clockAt(new Date(at), zone).minute);
  const pair = ({ match: m }: Placed) => (m.team1 && m.team2 ? `${m.team1.name} vs ${m.team2.name}` : "another match");
  const warnings: string[] = [];
  const onCourt = now.find((p) => p.courtId === court.id && overlap(p, own));
  if (onCourt) warnings.push(`${court.name} also has ${pair(onCourt)} at ${text(onCourt.start)}.`);
  const waits = now.filter((p) => feeds(p, own) && p.end > own.start).sort((a, b) => b.end - a.end)[0];
  if (waits) warnings.push(`Its teams come from a match that ends at ${text(waits.end)}.`);
  const next = now.filter((p) => feeds(own, p) && own.end > p.start).sort((a, b) => a.start - b.start)[0];
  if (next) warnings.push(`It ends after its teams’ next match starts, at ${text(next.start)}.`);
  const team = now.find((p) => p !== onCourt && overlap(p, own) && shares(p, own));
  if (team) warnings.push(`${shares(own, team) === match.team1Id ? match.team1!.name : match.team2!.name} also plays at ${text(team.start)}.`);
  // Matches moved along with it can run into something too, but only count what wasn't so already.
  const shifted = later.filter((m) => {
    const [was, is] = [before.find((p) => p.match === m)!, now.find((p) => p.match === m)!];
    return now.some((p, i) => clash(is, p) && !clash(was, before[i]!));
  }).length;
  if (shifted > 0) warnings.push(shifted === 1 ? "A later match that moves with it would overlap another one." : `${shifted} later matches that move with it would overlap others.`);

  return {
    tournamentId,
    warnings,
    before: [match, ...later].map(saved),
    slots: [
      { matchId: match.id, courtId: court.id, time: new Date(time).toISOString(), movedByHand: true },
      ...later.map((m) => ({ ...saved(m), time: new Date(m.scheduledTime!.getTime() + by).toISOString() })),
    ],
  };
}

const venueOfMatch = async (tx: Tx, matchId: string) =>
  (await tx.match.findUniqueOrThrow({ where: { id: matchId }, select: { stage: { select: { event: { select: { tournament: { select: { id: true, location: { select: { id: true, timeZone: true } } } } } } } } } })).stage.event.tournament;

/** What moving a match would run into, to say before it's saved. */
export async function checkMove(tx: Tx, input: z.infer<typeof moveInput>) {
  const { location } = await venueOfMatch(tx, input.matchId);
  return (await planMove(tx, input, location?.timeZone ?? input.timeZone)).warnings;
}

/** Moves a match, over another if need be, and returns where everything it moved was. */
export async function moveMatch(tx: Tx, input: z.infer<typeof moveInput>) {
  const { id, location } = await venueOfMatch(tx, input.matchId);
  if (!location) throw badRequest("Choose the tournament's venue first");
  await tx.$queryRaw`SELECT id FROM "Tournament" WHERE id = ${id} FOR UPDATE`;
  const { slots, before } = await planMove(tx, input, await venueZone(tx, location, input.timeZone));
  await writeSlots(tx, slots);
  return { before };
}
