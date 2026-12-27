import { z } from "zod";
import { poolSize } from "@volleyxp/core";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure, publicProcedure } from "../trpc";
import { assertPoolOwner, assertStageOwner } from "../ownership";
import { byPoolName, poolFinished, poolStandings } from "../../lib/poolStandings";
import { poolCount } from "../poolPlan";
import { writePools } from "../poolWrite";
import { advanceTournament, lockEvent } from "../registration";
import { seedTeams } from "../seeding";

const badRequest = (message: string) => new TRPCError({ code: "BAD_REQUEST", message });
const conflict = (message: string) => new TRPCError({ code: "CONFLICT", message });
const isPools = (type: string) => type === "POOL_PLAY" || type === "ROUND_ROBIN";

export const poolRouter = router({
  getByStage: publicProcedure
    .input(z.object({ stageId: z.string() }))
    .query(async ({ ctx, input }) => {
      const pools = await ctx.prisma.pool.findMany({
        where: { stageId: input.stageId },
        include: { teams: { include: { team: { omit: { inviteCode: true } } }, orderBy: { seed: "asc" } } },
      });
      return pools.sort(byPoolName);
    }),

  // Each pool's teams in the order they stand, and whether its matches are all done.
  standings: publicProcedure
    .input(z.object({ stageId: z.string() }))
    .query(async ({ ctx, input }) => {
      const pools = await ctx.prisma.pool.findMany({
        where: { stageId: input.stageId },
        select: {
          id: true,
          name: true,
          teams: { select: { seed: true, team: { select: { id: true, name: true } } } },
          matches: {
            select: {
              status: true,
              team1Id: true,
              team2Id: true,
              winnerId: true,
              games: { select: { team1Score: true, team2Score: true, winnerId: true } },
            },
          },
        },
      });
      return pools.sort(byPoolName).map(({ id, name, teams, matches }) => ({
        id,
        name,
        finished: poolFinished(matches),
        teams: poolStandings(teams.map((t) => ({ teamId: t.team.id, name: t.team.name, seed: t.seed })), matches),
      }));
    }),

  // Draws the first stage's pools from the event's teams and makes every match. Later
  // stages fill up as the ones before them finish. To redo it, clear the stage first.
  generate: protectedProcedure
    .input(z.object({ stageId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const { eventId, type } = await assertStageOwner(ctx.prisma, ctx.userId, input.stageId);
      if (!isPools(type)) throw badRequest("Only pool-play and round-robin stages have pools");
      return ctx.prisma.$transaction(async (tx) => {
        // Holds sign-ups and a second click back until the pools are made.
        const event = await lockEvent(tx, eventId);
        const stage = await tx.stage.findFirstOrThrow({
          where: { eventId },
          orderBy: { order: "asc" },
          select: { id: true, poolSize: true, _count: { select: { pools: true, matches: true } } },
        });
        if (stage.id !== input.stageId) throw badRequest("Only the event's first stage takes its teams from registration");
        if (stage._count.pools > 0 || stage._count.matches > 0) throw conflict("This stage already has pools. Clear them to make new ones.");
        if (!stage.poolSize) throw badRequest("Set how many teams a pool can have first");

        const teams = await seedTeams(tx, eventId);
        const plan = poolCount(teams.length, stage.poolSize);
        if ("problem" in plan) throw badRequest(plan.problem);
        const pools = await writePools(tx, { stageId: stage.id, teamIds: teams.map((t) => t.id), count: plan.count });
        // Making the pools closes registration for good, as making a bracket does.
        await tx.event.update({ where: { id: eventId }, data: { status: "IN_PROGRESS" }, select: { id: true } });
        await advanceTournament(tx, event.tournamentId, "IN_PROGRESS");
        return pools;
      });
    }),

  // Removes a stage's pools and their matches, while none has been started.
  clear: protectedProcedure
    .input(z.object({ stageId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const { type } = await assertStageOwner(ctx.prisma, ctx.userId, input.stageId);
      if (!isPools(type)) throw badRequest("Only pool-play and round-robin stages have pools");
      return ctx.prisma.$transaction(async (tx) => {
        // Scoring locks the match it is on, so wait for any score being saved.
        await tx.$queryRaw`SELECT id FROM "Match" WHERE "stageId" = ${input.stageId} ORDER BY id FOR UPDATE`;
        const started = await tx.match.count({
          where: { stageId: input.stageId, OR: [{ status: { in: ["IN_PROGRESS", "COMPLETED"] } }, { games: { some: {} } }] },
        });
        if (started > 0) throw conflict("Matches in this stage have started, so its pools can't be cleared");
        await tx.match.deleteMany({ where: { stageId: input.stageId } });
        await tx.pool.deleteMany({ where: { stageId: input.stageId } });
      });
    }),

  create: protectedProcedure
    .input(z.object({ stageId: z.string(), name: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const stage = await assertStageOwner(ctx.prisma, ctx.userId, input.stageId);
      if (!isPools(stage.type)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Only pool-play and round-robin stages have pools" });
      }
      return ctx.prisma.pool.create({ data: input });
    }),

  rename: protectedProcedure
    .input(z.object({ id: z.string(), name: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      await assertPoolOwner(ctx.prisma, ctx.userId, input.id);
      return ctx.prisma.pool.update({ where: { id: input.id }, data: { name: input.name } });
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await assertPoolOwner(ctx.prisma, ctx.userId, input.id);
      // Deleting a pool would detach its matches rather than remove them.
      const matches = await ctx.prisma.match.count({ where: { poolId: input.id } });
      if (matches > 0) throw conflict("This pool has matches and can't be deleted");
      return ctx.prisma.pool.delete({ where: { id: input.id } });
    }),

  // Adds a team to a pool, or updates its seed if it's already there.
  assignTeam: protectedProcedure
    .input(z.object({ poolId: z.string(), teamId: z.string(), seed: z.number().int().min(1).optional() }))
    .mutation(async ({ ctx, input }) => {
      const pool = await assertPoolOwner(ctx.prisma, ctx.userId, input.poolId);

      const sameEvent = await ctx.prisma.team.count({
        where: { id: input.teamId, event: { stages: { some: { id: pool.stageId } } } },
      });
      if (!sameEvent) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Team must belong to this stage's event" });
      }

      // A team plays in one pool per stage.
      const elsewhere = await ctx.prisma.poolTeam.count({
        where: { teamId: input.teamId, poolId: { not: input.poolId }, pool: { stageId: pool.stageId } },
      });
      if (elsewhere > 0) throw conflict("Team is already in another pool in this stage");

      // Pool sheet is designed for pools of up to poolSize.max teams.
      const others = await ctx.prisma.poolTeam.count({ where: { poolId: input.poolId, teamId: { not: input.teamId } } });
      if (others >= poolSize.max) throw conflict(`A pool holds at most ${poolSize.max} teams`);

      const { poolId, teamId, seed } = input;
      return ctx.prisma.poolTeam.upsert({
        where: { poolId_teamId: { poolId, teamId } },
        update: { seed },
        create: { poolId, teamId, seed },
      });
    }),

  removeTeam: protectedProcedure
    .input(z.object({ poolId: z.string(), teamId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await assertPoolOwner(ctx.prisma, ctx.userId, input.poolId);
      const played = await ctx.prisma.match.count({
        where: { poolId: input.poolId, OR: [{ team1Id: input.teamId }, { team2Id: input.teamId }] },
      });
      if (played > 0) throw conflict("Team has matches in this pool and can't be removed");
      return ctx.prisma.poolTeam.deleteMany({ where: { poolId: input.poolId, teamId: input.teamId } });
    }),
});
