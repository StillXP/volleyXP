import { TRPCError } from "@trpc/server";
import type { Prisma } from "../generated/prisma/client";
import { bracketPlace, readMatchFormat, rulesFor } from "../lib/matchFormat";
import { byPoolName } from "../lib/poolStandings";
import { playOrder, type StageData } from "../lib/stageView";
import { clockAt } from "../lib/venueTime";
import { lockEvent } from "./registration";
import { restoreSlots, saveSchedule, scheduleStage, stageSlots, type SavedSlot, type StageSchedule } from "./schedule";

const team = { select: { id: true, name: true, seed: true } } as const;

const stageSelect = {
  id: true,
  matchFormat: true,
  event: { select: { bestOf: true, pointsToWin: true, pointsToWinLastGame: true, tournament: { select: { location: { select: { timeZone: true } } } } } },
  pools: { select: { id: true, name: true, teams: { select: { teamId: true, seed: true, team: { select: { name: true } } } } } },
  matches: {
    select: {
      id: true, poolId: true, bracketKey: true, bracketPosition: true, status: true, team1Id: true, team2Id: true, team1: team, team2: team,
      winnerId: true, nextLoserMatchId: true, scheduledTime: true, actualStartTime: true, court: { select: { id: true, name: true } },
      games: { orderBy: { gameNumber: "asc" }, select: { gameNumber: true, team1Score: true, team2Score: true, winnerId: true } },
    },
  },
} as const satisfies Prisma.StageSelect;

/** A stage's pools and matches, in the order they are played. Both are empty until it has its teams. */
export const loadStage = async (db: Prisma.TransactionClient, stageId: string) =>
  stageData(await db.stage.findUniqueOrThrow({ where: { id: stageId }, select: stageSelect }));

/** The same for several stages at once, by stage id. */
export async function loadStages(db: Prisma.TransactionClient, stageIds: string[]): Promise<Map<string, StageData>> {
  if (stageIds.length === 0) return new Map();
  const rows = await db.stage.findMany({ where: { id: { in: stageIds } }, select: stageSelect });
  return new Map(rows.map((row) => [row.id, stageData(row)]));
}

function stageData({ matchFormat, event, pools, matches }: Prisma.StageGetPayload<{ select: typeof stageSelect }>): StageData {
  const format = readMatchFormat(matchFormat);
  const keys = matches.map((m) => m.bracketKey);
  const zone = event.tournament.location?.timeZone;
  const inOrder = [...pools].sort(byPoolName);
  return {
    pools: inOrder.map((p) => ({ id: p.id, name: p.name, teams: p.teams.map((t) => ({ teamId: t.teamId, seed: t.seed, name: t.team.name })) })),
    matches: playOrder(matches, inOrder.map((p) => p.id)).map(({ bracketPosition: _position, ...m }) => ({
      ...m,
      startMinute: m.scheduledTime && zone ? clockAt(m.scheduledTime, zone).minute : null,
      rules: rulesFor(format, event, bracketPlace(m.bracketKey, keys)),
    })),
  };
}

interface StageDetails {
  stageId: string;
  eventId: string;
  name: string;
  courtIds: string[];
  /** Null takes it away, and leaving it out keeps the one it has. */
  schedule?: StageSchedule | null;
  timeZone?: string;
  /** Puts these matches back instead of scheduling them again, to undo a save. */
  slots?: SavedSlot[];
}

/**
 * Renames a stage and sets its courts and schedule. No courts, or all of them, means it uses
 * whatever the event has. When the courts or schedule change, its matches are scheduled
 * again. Returns where they were.
 */
export async function saveStageDetails(tx: Prisma.TransactionClient, { stageId, eventId, name, courtIds, schedule, timeZone, slots }: StageDetails) {
  const { tournamentId } = await lockEvent(tx, eventId);
  const before = await stageSlots(tx, stageId);
  const old = await tx.stage.findUniqueOrThrow({ where: { id: stageId }, select: { firstMatchMinute: true, matchMinutes: true, courts: { select: { courtId: true } } } });
  const allocated = (await tx.eventCourt.findMany({ where: { eventId }, select: { courtId: true } })).map((c) => c.courtId);
  const chosen = [...new Set(courtIds)];
  if (chosen.some((id) => !allocated.includes(id))) throw new TRPCError({ code: "BAD_REQUEST", message: "Courts must be ones this event uses" });
  await tx.stage.update({ where: { id: stageId }, data: { name }, select: { id: true } });
  await tx.stageCourt.deleteMany({ where: { stageId } });
  const own = chosen.length < allocated.length ? chosen : [];
  await tx.stageCourt.createMany({ data: own.map((courtId) => ({ stageId, eventId, courtId })) });

  const newCourts = own.length !== old.courts.length || old.courts.some((c) => !own.includes(c.courtId));
  const newSchedule = schedule !== undefined && (schedule?.start !== (old.firstMatchMinute ?? undefined) || schedule?.minutes !== (old.matchMinutes ?? undefined));
  if (newSchedule) await saveSchedule(tx, stageId, schedule, timeZone);
  if (slots) await restoreSlots(tx, tournamentId, slots);
  else if (newCourts || newSchedule) await scheduleStage(tx, stageId);
  return { before };
}
