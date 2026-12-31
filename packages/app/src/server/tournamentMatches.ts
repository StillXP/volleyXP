import type { Prisma } from "../generated/prisma/client";
import { eventFinished } from "../lib/eventSummary";
import { stageTag, type HomeStage } from "../lib/tournamentHome";
import { listMatches } from "../lib/tournamentMatches";
import { imageUrl } from "./imageStorage";
import { stageDay } from "./stageDay";
import { loadStages } from "./stageManage";

/** Every match in a tournament's published events, and what the frame around its pages shows. */
export async function loadMatches(db: Prisma.TransactionClient, id: string) {
  const { startDate, status, events, imagePath, location, ...tournament } = await db.tournament.findUniqueOrThrow({
    where: { id },
    select: {
      id: true,
      name: true,
      imagePath: true,
      status: true,
      startDate: true,
      location: { select: { timeZone: true } },
      owner: { select: { name: true } },
      events: {
        where: { status: { not: "DRAFT" } },
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true, status: true, firstDay: true, stages: { orderBy: { order: "asc" }, select: { id: true, name: true, type: true, day: true } } },
      },
    },
  });
  const data = await loadStages(db, events.flatMap((e) => e.stages.map((s) => s.id)));
  const stages: HomeStage[] = events.flatMap((e) =>
    e.stages.map(({ day, ...s }) => ({ ...s, tag: stageTag(s, e.stages), day: stageDay(startDate, e, day), event: { id: e.id, name: e.name }, data: data.get(s.id) ?? { pools: [], matches: [] } }))
  );
  const finished = (e: (typeof events)[number]) =>
    eventFinished({
      status: e.status,
      stages: e.stages.map((s) => {
        const matches = data.get(s.id)?.matches ?? [];
        return { type: s.type, matches: matches.length, done: matches.filter((m) => m.status === "COMPLETED" || m.status === "CANCELLED").length };
      }),
    });
  return {
    ...tournament,
    image: imageUrl(imagePath),
    timeZone: location?.timeZone ?? null,
    events: events.map((e) => ({ id: e.id, name: e.name, pages: e.stages.filter((s) => data.get(s.id)?.matches.length).map(({ id, name }) => ({ id, name })) })),
    // Nothing more will change.
    over: status === "COMPLETED" || status === "CANCELLED" || (events.length > 0 && events.every(finished)),
    matches: listMatches(stages),
  };
}
