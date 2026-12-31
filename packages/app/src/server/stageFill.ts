import { TRPCError } from "@trpc/server";
import type { Prisma } from "../generated/prisma/client";
import { incomingTeams, isPools, type IncomingTeam } from "../lib/stageFlow";
import { writeBracketMatches } from "./bracketWrite";
import { poolCount } from "./poolPlan";
import { writePools } from "./poolWrite";
import { advanceTournament, conflict, lockEvent } from "./registration";
import { scheduleStage } from "./schedule";
import { playingTeams, seedTeams } from "./seeding";

type Tx = Prisma.TransactionClient;

const badRequest = (message: string) => new TRPCError({ code: "BAD_REQUEST", message });

/** Waits for any score being saved in these stages, and holds off new ones. */
const lockMatches = (tx: Tx, stageIds: string[]) =>
  tx.$queryRaw`SELECT id FROM "Match" WHERE "stageId" = ANY(${stageIds}) ORDER BY id FOR UPDATE`;

/** Refuses once a later stage has been filled from this one, since its results decided who went. */
export async function assertNotMovedOn(tx: Tx, stageId: string) {
  const filled = await tx.stageLink.findFirst({
    where: { fromStageId: stageId, toStage: { matches: { some: {} } } },
    select: { toStage: { select: { name: true } } },
  });
  if (filled) throw conflict(`Teams have already moved on to ${filled.toStage.name}. Clear it before changing results here.`);
}

export interface Incoming {
  /** The stage already has its teams. */
  filled: boolean;
  /** Stages that have to finish first. */
  waitingFor: string[];
  /** In the order they will be seeded. */
  teams: (IncomingTeam & { name: string })[];
  /** Why these teams can't fill the stage, if they can't. */
  problem: string | null;
}

/** Who a stage is about to get: from the stages before it, or from registration for the first one. */
export async function loadIncoming(tx: Tx, stageId: string): Promise<Incoming & { fromRegistration: boolean }> {
  const stage = await tx.stage.findUniqueOrThrow({
    where: { id: stageId },
    select: { eventId: true, order: true, type: true, poolSize: true, _count: { select: { matches: true, pools: true } } },
  });
  const sources = await tx.stage.findMany({
    where: { next: { some: { toStageId: stageId } } },
    orderBy: { order: "asc" },
    select: {
      id: true,
      name: true,
      type: true,
      next: { where: { toStageId: stageId }, select: { place: true, andBelow: true } },
      pools: { select: { id: true, name: true, teams: { select: { teamId: true, seed: true, team: { select: { name: true } } } } } },
      matches: {
        select: {
          poolId: true,
          bracketKey: true,
          status: true,
          team1Id: true,
          team2Id: true,
          winnerId: true,
          nextLoserMatchId: true,
          games: { select: { team1Score: true, team2Score: true, winnerId: true } },
        },
      },
    },
  });
  const earlier = await tx.stage.count({ where: { eventId: stage.eventId, order: { lt: stage.order } } });
  const fromRegistration = earlier === 0;
  const registered = await playingTeams(tx, stage.eventId);

  let waitingFor: string[] = [];
  let teams: IncomingTeam[];
  if (fromRegistration) {
    teams = registered.map((t) => ({ teamId: t.id, from: "Registration", group: null }));
  } else {
    const flow = sources.map((s) => ({
      ...s,
      pools: s.pools.map((p) => ({ ...p, teams: p.teams.map((t) => ({ teamId: t.teamId, seed: t.seed, name: t.team.name })) })),
    }));
    ({ waitingFor, teams } = incomingTeams(flow));
  }

  let problem: string | null = null;
  if (!fromRegistration && sources.length === 0) problem = "No stage sends teams here yet";
  else if (waitingFor.length > 0) problem = null;
  else if (isPools(stage.type)) {
    const plan = stage.poolSize ? poolCount(teams.length, stage.poolSize) : { problem: "Set how many teams a pool can have first" };
    if ("problem" in plan) problem = plan.problem;
  } else if (teams.length < 2 || teams.length > 64) problem = "A bracket needs between 2 and 64 teams";

  // A team that withdrew part way still holds its place, so names come from every team.
  const names = new Map(
    (await tx.team.findMany({ where: { id: { in: teams.map((t) => t.teamId) } }, select: { id: true, name: true } })).map((t) => [t.id, t.name])
  );
  return {
    fromRegistration,
    filled: stage._count.matches > 0 || stage._count.pools > 0,
    waitingFor,
    teams: teams.map((t) => ({ ...t, name: names.get(t.teamId)! })),
    problem,
  };
}

/**
 * Gives a stage its teams and makes all of its matches. `teamIds` is who the organizer
 * confirmed, in order, so a result or sign-up that came in since can't slip through.
 */
export async function fillStage(tx: Tx, input: { stageId: string; eventId: string; teamIds: string[] }) {
  // Holds back sign-ups, and a second click.
  const event = await lockEvent(tx, input.eventId);
  const sources = await tx.stageLink.findMany({ where: { toStageId: input.stageId }, select: { fromStageId: true } });
  await lockMatches(tx, sources.map((s) => s.fromStageId));

  const incoming = await loadIncoming(tx, input.stageId);
  if (incoming.filled) throw conflict("This stage already has its teams. Clear it to fill it again.");
  if (incoming.waitingFor.length > 0) throw conflict(`${incoming.waitingFor.join(" and ")} must finish first`);
  if (incoming.problem) throw badRequest(incoming.problem);
  const ids = incoming.teams.map((t) => t.teamId);
  if (ids.length !== input.teamIds.length || ids.some((id, i) => id !== input.teamIds[i])) {
    throw conflict("The teams have changed since you looked. Check them and confirm again.");
  }

  const stage = await tx.stage.findUniqueOrThrow({ where: { id: input.stageId }, select: { type: true, poolSize: true } });
  if (incoming.fromRegistration) await seedTeams(tx, input.eventId);
  if (isPools(stage.type)) {
    const plan = poolCount(ids.length, stage.poolSize!);
    if ("problem" in plan) throw badRequest(plan.problem);
    const groups = new Map(incoming.teams.map((t) => [t.teamId, t.group]));
    await writePools(tx, { stageId: input.stageId, teamIds: ids, count: plan.count, groupOf: (id) => groups.get(id) ?? null });
  } else {
    const teams = incoming.teams.map((t, i) => ({ id: t.teamId, name: t.name, seed: i + 1 }));
    await writeBracketMatches(tx, { stageId: input.stageId, teams, format: stage.type === "DOUBLE_ELIM" ? "double" : "single" });
  }
  await scheduleStage(tx, input.stageId);

  if (incoming.fromRegistration) {
    // The first matches close registration for good.
    await tx.event.update({ where: { id: input.eventId }, data: { status: "IN_PROGRESS" }, select: { id: true } });
    await advanceTournament(tx, event.tournamentId, "IN_PROGRESS");
  }
}

/**
 * Takes a stage's teams and matches back out, while none of its matches has started. With
 * none left in the event, it goes back to how it was before it started, with registration closed.
 */
export async function clearStage(tx: Tx, stageId: string) {
  await lockMatches(tx, [stageId]);
  const started = await tx.match.count({
    where: { stageId, OR: [{ status: { in: ["IN_PROGRESS", "COMPLETED"] } }, { games: { some: {} } }] },
  });
  if (started > 0) throw conflict("Matches in this stage have started, so it can't be cleared");
  await tx.match.deleteMany({ where: { stageId } });
  await tx.pool.deleteMany({ where: { stageId } });
  await tx.event.updateMany({ where: { status: "IN_PROGRESS", stages: { some: { id: stageId }, none: { matches: { some: {} } } } }, data: { status: "SEEDING" } });
}
