import type { Prisma } from "../generated/prisma/client";
import { byName } from "../lib/courts";
import { addDays, toDay } from "../lib/days";
import { eventFinished } from "../lib/eventSummary";
import { readPayouts } from "../lib/payouts";
import { stageTag, type EventState } from "../lib/tournamentHome";
import { loadFormat } from "./formatSave";
import { imageUrl } from "./imageStorage";
import { visibleEvent } from "./ownership";
import { notFound } from "./registration";
import { stageDay } from "./stageDay";
import { loadStages } from "./stageManage";

const states = { DRAFT: "published", PUBLISHED: "published", REGISTRATION: "open", SEEDING: "closed", IN_PROGRESS: "live", COMPLETED: "completed" } as const;

/**
 * Everything an event's public pages show: its format, teams and matches, and the
 * tournament around it. A draft is its organizer's alone; anyone else gets the same answer
 * as for a missing one. Selects the owner's id and name, how many players a team has, and
 * never an email or an invite code.
 */
export async function loadEventPage(db: Prisma.TransactionClient, id: string, userId: string | null) {
  const event = await db.event.findFirst({
    where: { id, ...visibleEvent(userId) },
    select: {
      id: true,
      name: true,
      description: true,
      status: true,
      firstDay: true,
      days: true,
      payouts: true,
      courts: { select: { court: { select: { id: true, name: true } } } },
      tournament: {
        select: {
          id: true,
          name: true,
          imagePath: true,
          status: true,
          startDate: true,
          location: { select: { timeZone: true } },
          owner: { select: { id: true, name: true } },
          streams: { orderBy: { order: "asc" }, select: { name: true, url: true, courtId: true } },
          events: {
            where: { OR: [{ status: { not: "DRAFT" } }, { id }] },
            orderBy: { createdAt: "asc" },
            select: { id: true, name: true, stages: { orderBy: { order: "asc" }, where: { matches: { some: {} } }, select: { id: true, name: true } } },
          },
        },
      },
      teams: {
        where: { status: { not: "WITHDRAWN" } },
        // The order they would be seeded in, as seeding.ts has it.
        orderBy: [{ seed: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
        select: { id: true, name: true, seed: true, status: true, _count: { select: { members: true } } },
      },
    },
  });
  if (!event) throw notFound("Event not found");

  const { tournament, courts, teams, payouts, firstDay, days, ...rest } = event;
  const { startDate, streams, events, imagePath, location, ...around } = tournament;
  const format = await loadFormat(db, id);
  const data = await loadStages(db, format.stages.map((s) => s.key));
  const allCourts = courts.map((c) => c.court).sort(byName);
  const stages = format.stages.map((s) => {
    const own = format.courts.find((c) => c.key === s.key)?.courtIds;
    return {
      id: s.key,
      name: s.name,
      type: s.type,
      format: s,
      tag: stageTag(s, format.stages),
      day: stageDay(startDate, event, s.day),
      event: { id, name: event.name },
      // A stage without courts of its own uses all of the event's.
      courts: allCourts.filter((c) => !own || own.includes(c.id)).map((c) => c.name),
      data: data.get(s.key) ?? { pools: [], matches: [] },
    };
  });
  const over = (status: string) => status === "COMPLETED" || status === "CANCELLED";
  const finished = eventFinished({ status: event.status, stages: stages.map(({ type, data }) => ({ type, matches: data.matches.length, done: data.matches.filter((m) => over(m.status)).length })) });
  const state: EventState = finished ? "completed" : states[event.status];
  const starts = startDate && addDays(toDay(startDate), firstDay - 1);
  return {
    ...rest,
    state,
    teamSize: format.teamSize,
    entryCap: format.entryCap,
    rules: format.rules,
    payouts: readPayouts(payouts),
    starts,
    ends: starts && addDays(starts, days - 1),
    courts: allCourts.map((c) => c.name),
    // A stream of one court is for the events that play on it.
    streams: streams.filter((s) => !s.courtId || allCourts.some((c) => c.id === s.courtId)).map(({ name, url }) => ({ name, url })),
    teams: teams.map((t) => ({ id: t.id, name: t.name, seed: t.seed, players: t._count.members, waiting: t.status === "WAITLISTED" })),
    stages,
    timeZone: location?.timeZone ?? null,
    tournament: { ...around, image: imageUrl(imagePath), events: events.map((e) => ({ id: e.id, name: e.name, pages: e.stages })) },
  };
}
