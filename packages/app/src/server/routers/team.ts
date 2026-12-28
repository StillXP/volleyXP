import { z } from "zod";
import { router, protectedProcedure, publicProcedure } from "../trpc";
import { assertEventOwner, assertTeamOwner, visibleEvent } from "../ownership";
import { addTeam, moveSeed, removeTeams } from "../teamAdmin";
import { TeamStatus } from "../../generated/prisma/client";

// Public responses never include a member's email.
const members = { include: { user: { select: { id: true, name: true } } } } as const;

export const teamRouter = router({
  getByEvent: publicProcedure
    .input(z.object({ eventId: z.string() }))
    .query(({ ctx, input }) =>
      ctx.prisma.team.findMany({
        where: { eventId: input.eventId, event: visibleEvent(ctx.userId) },
        include: { members },
        // The invite code is a secret for the team's own captain (see registration.mine).
        omit: { inviteCode: true },
        // The order they would be seeded in, as seeding.ts has it.
        orderBy: [{ seed: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
      })
    ),

  // Adds a team by hand, such as a walk-up. It joins the waitlist when the event is full.
  create: protectedProcedure
    .input(
      z.object({
        eventId: z.string(),
        name: z.string().trim().min(1).max(60),
        seed: z.number().int().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      await assertEventOwner(ctx.prisma, ctx.userId, input.eventId);
      return ctx.prisma.$transaction((tx) => addTeam(tx, input));
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1).optional(),
        seed: z.number().int().optional(),
        status: z.nativeEnum(TeamStatus).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;
      await assertTeamOwner(ctx.prisma, ctx.userId, id);
      return ctx.prisma.team.update({ where: { id }, data, omit: { inviteCode: true } });
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const { eventId } = await assertTeamOwner(ctx.prisma, ctx.userId, input.id);
      return ctx.prisma.$transaction((tx) => removeTeams(tx, eventId, [input.id]));
    }),

  // Removes several teams at once, waiting ones included.
  remove: protectedProcedure
    .input(z.object({ eventId: z.string(), teamIds: z.array(z.string()).min(1).max(512) }))
    .mutation(async ({ ctx, input }) => {
      await assertEventOwner(ctx.prisma, ctx.userId, input.eventId);
      return ctx.prisma.$transaction((tx) => removeTeams(tx, input.eventId, input.teamIds));
    }),

  // Moves a team to a seed; the teams between shift by one.
  moveSeed: protectedProcedure
    .input(z.object({ id: z.string(), seed: z.number().int().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const { eventId } = await assertTeamOwner(ctx.prisma, ctx.userId, input.id);
      await ctx.prisma.$transaction((tx) => moveSeed(tx, { eventId, teamId: input.id, seed: input.seed }));
    }),
});
