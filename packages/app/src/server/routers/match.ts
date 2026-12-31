import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure, publicProcedure } from "../trpc";
import { assertMatchOwner, assertStageOwner, assertTournamentOwner, visibleEvent } from "../ownership";
import { assertNotMovedOn } from "../stageFill";
import { completeByForfeit, recordGameScore, reopenMatch, saveScore } from "../matchScoring";
import { checkMove, moveInput, moveMatch, restoreSlots, slotsInput } from "../schedule";
import { bracketPlace, readMatchFormat, rulesFor } from "../../lib/matchFormat";
import { MatchStatus } from "../../generated/prisma/client";

const setScores = z.array(z.object({ team1Score: z.number().int().min(0).max(999), team2Score: z.number().int().min(0).max(999) })).max(7);

// Anyone can read matches, so never the code that lets someone join a team.
const publicTeam = { omit: { inviteCode: true } } as const;

const matchInclude = {
  team1: publicTeam,
  team2: publicTeam,
  winner: publicTeam,
  court: true,
  games: { orderBy: { gameNumber: "asc" as const } },
} as const;

export const matchRouter = router({
  // Each match carries the rules it is played to, which can differ by side and round.
  getByStage: publicProcedure
    .input(z.object({ stageId: z.string() }))
    .query(async ({ ctx, input }) => {
      const [stage, matches] = await Promise.all([
        ctx.prisma.stage.findUnique({
          where: { id: input.stageId, event: visibleEvent(ctx.userId) },
          select: { matchFormat: true, event: { select: { bestOf: true, pointsToWin: true, pointsToWinLastGame: true } } },
        }),
        ctx.prisma.match.findMany({
          where: { stageId: input.stageId },
          include: matchInclude,
          orderBy: [{ bracketRound: "asc" }, { bracketPosition: "asc" }, { scheduledTime: "asc" }],
        }),
      ]);
      if (!stage) return [];
      const format = readMatchFormat(stage.matchFormat);
      const keys = matches.map((m) => m.bracketKey);
      return matches.map((m) => ({ ...m, rules: rulesFor(format, stage.event, bracketPlace(m.bracketKey, keys)) }));
    }),

  getByEvent: publicProcedure
    .input(z.object({ eventId: z.string() }))
    .query(({ ctx, input }) =>
      ctx.prisma.match.findMany({
        where: { stage: { eventId: input.eventId, event: visibleEvent(ctx.userId) } },
        include: { ...matchInclude, stage: true, pool: true },
        orderBy: [{ scheduledTime: "asc" }, { createdAt: "asc" }],
      })
    ),

  create: protectedProcedure
    .input(
      z.object({
        stageId: z.string(),
        poolId: z.string().optional(),
        team1Id: z.string().optional(),
        team2Id: z.string().optional(),
        courtId: z.string().optional(),
        scheduledTime: z.string().datetime().optional(),
        bracketRound: z.string().optional(),
        bracketPosition: z.number().int().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      await assertStageOwner(ctx.prisma, ctx.userId, input.stageId);
      await assertNotMovedOn(ctx.prisma, input.stageId);

      // Teams must belong to the event this stage is part of.
      const teamIds = [...new Set([input.team1Id, input.team2Id].filter((id): id is string => !!id))];
      if (teamIds.length > 0) {
        const valid = await ctx.prisma.team.count({
          where: { id: { in: teamIds }, event: { stages: { some: { id: input.stageId } } } },
        });
        if (valid !== teamIds.length) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Teams must belong to this stage's event" });
        }
      }

      // A pool must belong to this stage, which must be one that has pools.
      if (input.poolId) {
        const validPool = await ctx.prisma.pool.count({
          where: { id: input.poolId, stageId: input.stageId, stage: { type: { in: ["POOL_PLAY", "ROUND_ROBIN"] } } },
        });
        if (!validPool) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Pool must belong to this pool-play or round-robin stage" });
        }
        // Pool matches are only between teams drawn into that pool.
        if (teamIds.length > 0) {
          const inPool = await ctx.prisma.poolTeam.count({ where: { poolId: input.poolId, teamId: { in: teamIds } } });
          if (inPool !== teamIds.length) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "Teams must be assigned to this pool" });
          }
        }
      }

      // A court must be one of the courts allocated to this stage's event.
      if (input.courtId) {
        const allocated = await ctx.prisma.eventCourt.count({
          where: { courtId: input.courtId, event: { stages: { some: { id: input.stageId } } } },
        });
        if (!allocated) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Court is not allocated to this event" });
        }
      }

      const { scheduledTime, ...rest } = input;
      return ctx.prisma.match.create({
        data: { ...rest, scheduledTime: scheduledTime ? new Date(scheduledTime) : undefined },
        include: matchInclude,
      });
    }),

  // Starts or cancels a match, or puts one back to scheduled. A match is completed by
  // scoring it (recordGame) or by complete; reopen undoes a forfeit.
  updateStatus: protectedProcedure
    .input(z.object({ id: z.string(), status: z.nativeEnum(MatchStatus) }))
    .mutation(async ({ ctx, input }) => {
      const match = await assertMatchOwner(ctx.prisma, ctx.userId, input.id);
      if (input.status === "COMPLETED") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Score the match, or use complete for a forfeit, to finish it" });
      }
      if (match.status === "COMPLETED") {
        throw new TRPCError({ code: "CONFLICT", message: "This match is completed. Edit its last game or reopen it." });
      }
      const data = input.status === "IN_PROGRESS" ? { status: input.status, actualStartTime: new Date() } : { status: input.status };
      if (match.status !== "CANCELLED") return ctx.prisma.match.update({ where: { id: input.id }, data });
      // Bringing a match back reopens its stage, which mustn't happen as teams move on.
      return ctx.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Match" WHERE id = ${input.id} FOR UPDATE`;
        const { stageId } = await tx.match.findUniqueOrThrow({ where: { id: input.id }, select: { stageId: true } });
        await assertNotMovedOn(tx, stageId);
        return tx.match.update({ where: { id: input.id }, data });
      });
    }),

  // Records a game's score, which may be a game still being played (call it again as
  // points are scored). Finishing a game that wins the match completes the match and
  // moves the winner, and in double elimination the loser, into their next matches.
  recordGame: protectedProcedure
    .input(
      z.object({
        matchId: z.string(),
        gameNumber: z.number().int().min(1),
        team1Score: z.number().int().min(0),
        team2Score: z.number().int().min(0),
      })
    )
    .mutation(async ({ ctx, input }) => {
      await assertMatchOwner(ctx.prisma, ctx.userId, input.matchId);
      await ctx.prisma.$transaction((tx) => recordGameScore(tx, input));
      return ctx.prisma.match.findUniqueOrThrow({ where: { id: input.matchId }, include: matchInclude });
    }),

  // Replaces the whole score at once, with a forfeit if there is one, or clears it with neither.
  setScore: protectedProcedure
    .input(z.object({ matchId: z.string(), sets: setScores, from: setScores, forfeitWinnerId: z.string().nullish(), fromWinnerId: z.string().nullish() }))
    .mutation(async ({ ctx, input }) => {
      await assertMatchOwner(ctx.prisma, ctx.userId, input.matchId);
      await ctx.prisma.$transaction((tx) => saveScore(tx, input));
    }),

  // What a new court and time for a match would run into, to warn about before it's saved.
  checkMove: protectedProcedure.input(moveInput).query(async ({ ctx, input }) => {
    await assertMatchOwner(ctx.prisma, ctx.userId, input.matchId);
    return checkMove(ctx.prisma, input);
  }),

  // Gives a match another court or time. It returns where every match it moved was.
  move: protectedProcedure.input(moveInput).mutation(async ({ ctx, input }) => {
    await assertMatchOwner(ctx.prisma, ctx.userId, input.matchId);
    return ctx.prisma.$transaction((tx) => moveMatch(tx, input));
  }),

  // Undoes a move.
  putBack: protectedProcedure
    .input(z.object({ tournamentId: z.string(), slots: slotsInput }))
    .mutation(async ({ ctx, input }) => {
      await assertTournamentOwner(ctx.prisma, ctx.userId, input.tournamentId);
      await ctx.prisma.$transaction((tx) => restoreSlots(tx, input.tournamentId, input.slots));
    }),

  // Ends a match without playing it out (a forfeit or walkover) and moves the players on.
  complete: protectedProcedure
    .input(z.object({ id: z.string(), winnerId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await assertMatchOwner(ctx.prisma, ctx.userId, input.id);
      await ctx.prisma.$transaction((tx) => completeByForfeit(tx, { matchId: input.id, winnerId: input.winnerId }));
      return ctx.prisma.match.findUniqueOrThrow({ where: { id: input.id }, include: matchInclude });
    }),

  // Undoes a forfeit. To change a result decided by games, edit its last game instead.
  reopen: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await assertMatchOwner(ctx.prisma, ctx.userId, input.id);
      await ctx.prisma.$transaction((tx) => reopenMatch(tx, input.id));
      return ctx.prisma.match.findUniqueOrThrow({ where: { id: input.id }, include: matchInclude });
    }),
});
