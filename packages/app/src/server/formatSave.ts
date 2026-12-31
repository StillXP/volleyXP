import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { Prisma } from "../generated/prisma/client";
import { stagesInput } from "../lib/eventFormat";
import { readMatchFormat } from "../lib/matchFormat";
import { lockEvent, promoteWaitlist } from "./registration";
import { assertNothingFilled } from "./teamAdmin";

type Tx = Prisma.TransactionClient;

const badRequest = (message: string) => new TRPCError({ code: "BAD_REQUEST", message });

export const saveFormatInput = z.object({
  eventId: z.string(),
  // In the order they are played. A stage the event already has uses its id as its key.
  stages: stagesInput,
  // The event's courts each stage is played on; a stage left out uses all of them.
  courts: z.array(z.object({ key: z.string(), courtIds: z.array(z.string()).max(200) })).max(32).default([]),
  // Sent when a template is applied, so all of it is saved or none.
  teamSize: z.number().int().min(1).optional(),
  // Null takes the limit away, for Undo to put back an event that had none.
  entryCap: z.number().int().min(1).nullable().optional(),
  days: z.number().int().min(1).max(31).optional(),
});

/** Replaces an event's whole format. Returns each stage's id by the key it was sent with. */
export async function saveFormat(tx: Tx, input: z.infer<typeof saveFormatInput>) {
  const { eventId, stages, courts } = input;
  await lockEvent(tx, eventId);
  await assertNothingFilled(tx, eventId, "the event's format");

  const event = await tx.event.update({
    where: { id: eventId },
    data: { teamSize: input.teamSize, entryCap: input.entryCap, days: input.days },
    select: { days: true, entryCap: true, stages: { select: { id: true } }, courts: { select: { courtId: true } } },
  });
  if (stages.some((s) => s.day > event.days)) throw badRequest("A stage is on a day the event doesn't have");
  const keys = new Set(stages.map((s) => s.key));
  if (new Set(courts.map((c) => c.key)).size !== courts.length || courts.some((c) => !keys.has(c.key))) {
    throw badRequest("Courts must be for stages in this format");
  }
  const allocated = new Set(event.courts.map((c) => c.courtId));
  if (courts.some((c) => c.courtIds.some((id) => !allocated.has(id)))) throw badRequest("Courts must be ones this event uses");

  // Only this event's own stages count as known, so a key can't reach another event's.
  const known = new Set(event.stages.map((s) => s.id));
  // A new stage keeps the id it was made with in the editor, so it's the same stage in the
  // next save, or when a deleted one is put back.
  const made = stages.map((s) => s.key).filter((key) => !known.has(key) && z.uuid().safeParse(key).success);
  const taken = made.length > 0 ? new Set((await tx.stage.findMany({ where: { id: { in: made } }, select: { id: true } })).map((s) => s.id)) : new Set<string>();
  const idOf = new Map(stages.map((s) => [s.key, known.has(s.key) || (made.includes(s.key) && !taken.has(s.key)) ? s.key : randomUUID()]));
  const kept = [...idOf.values()];
  await tx.stage.deleteMany({ where: { eventId, id: { notIn: kept } } });
  await tx.stageLink.deleteMany({ where: { fromStage: { eventId } } });
  await tx.stageCourt.deleteMany({ where: { eventId } });
  // (eventId, order) is unique, so stages step out of the way before they swap places.
  await tx.$executeRaw`UPDATE "Stage" SET "order" = -"order" WHERE "eventId" = ${eventId}`;

  const rows = stages.map((s, i) => ({
    id: idOf.get(s.key)!,
    order: i + 1,
    name: s.name,
    type: s.type,
    day: s.day,
    poolSize: s.poolSize,
    matchFormat: s.matchFormat ?? Prisma.DbNull,
  }));
  for (const { id, ...data } of rows.filter((r) => known.has(r.id))) await tx.stage.update({ where: { id }, data, select: { id: true } });
  await tx.stage.createMany({ data: rows.filter((r) => !known.has(r.id)).map((r) => ({ ...r, eventId })) });
  await tx.stageLink.createMany({
    data: stages.flatMap((s) => s.next.map((l) => ({ fromStageId: idOf.get(s.key)!, place: l.place, andBelow: l.andBelow, toStageId: idOf.get(l.to)! }))),
  });
  await tx.stageCourt.createMany({
    data: courts.flatMap((c) => [...new Set(c.courtIds)].map((courtId) => ({ stageId: idOf.get(c.key)!, eventId, courtId }))),
  });

  // A higher limit can free places.
  if (input.entryCap !== undefined) await promoteWaitlist(tx, eventId, event.entryCap);
  return { stages: stages.map((s) => ({ key: s.key, id: idOf.get(s.key)! })) };
}

/** An event's format in the shape saveFormat takes, with how far each stage has got. */
export async function loadFormat(tx: Tx, eventId: string) {
  const event = await tx.event.findUniqueOrThrow({
    where: { id: eventId },
    select: {
      teamSize: true,
      entryCap: true,
      days: true,
      bestOf: true,
      pointsToWin: true,
      pointsToWinLastGame: true,
      stages: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          name: true,
          type: true,
          day: true,
          poolSize: true,
          matchFormat: true,
          firstMatchMinute: true,
          matchMinutes: true,
          courts: { select: { courtId: true } },
          next: { orderBy: { place: "asc" }, select: { place: true, andBelow: true, toStageId: true } },
          _count: { select: { matches: true, pools: true } },
        },
      },
    },
  });
  return {
    teamSize: event.teamSize,
    entryCap: event.entryCap,
    days: event.days,
    // How matches are played in a stage without a format of its own
    rules: { bestOf: event.bestOf, pointsToWin: event.pointsToWin, pointsToWinLastGame: event.pointsToWinLastGame },
    stages: event.stages.map((s) => ({
      key: s.id,
      name: s.name,
      type: s.type,
      day: s.day,
      poolSize: s.poolSize,
      matchFormat: readMatchFormat(s.matchFormat),
      next: s.next.map((l) => ({ place: l.place, andBelow: l.andBelow, to: l.toStageId })),
    })),
    courts: event.stages.filter((s) => s.courts.length > 0).map((s) => ({ key: s.id, courtIds: s.courts.map((c) => c.courtId) })),
    // When each stage's first match starts, and how long its matches get
    schedules: event.stages.flatMap((s) => (s.firstMatchMinute === null || s.matchMinutes === null ? [] : [{ key: s.id, start: s.firstMatchMinute, minutes: s.matchMinutes }])),
    filled: event.stages.filter((s) => s._count.matches > 0 || s._count.pools > 0).map((s) => s.id),
  };
}
