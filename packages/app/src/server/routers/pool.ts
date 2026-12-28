import { z } from "zod";
import { router, publicProcedure } from "../trpc";
import { visibleEvent } from "../ownership";
import { byPoolName, poolFinished, poolStandings } from "../../lib/poolStandings";

export const poolRouter = router({
  getByStage: publicProcedure
    .input(z.object({ stageId: z.string() }))
    .query(async ({ ctx, input }) => {
      const pools = await ctx.prisma.pool.findMany({
        where: { stageId: input.stageId, stage: { event: visibleEvent(ctx.userId) } },
        include: { teams: { include: { team: { omit: { inviteCode: true } } }, orderBy: { seed: "asc" } } },
      });
      return pools.sort(byPoolName);
    }),

  // Each pool's teams in the order they stand, and whether its matches are all done.
  standings: publicProcedure
    .input(z.object({ stageId: z.string() }))
    .query(async ({ ctx, input }) => {
      const pools = await ctx.prisma.pool.findMany({
        where: { stageId: input.stageId, stage: { event: visibleEvent(ctx.userId) } },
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
});
