import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure, publicProcedure } from "../trpc";
import { assertEventOwner, assertStageOwner, visibleEvent } from "../ownership";
import { clearStage, fillStage, loadIncoming } from "../stageFill";
import { loadStage, saveStageDetails } from "../stageManage";
import { previewSchedule, scheduleInput, slotsInput, timeZoneInput } from "../schedule";
import { StageType } from "../../generated/prisma/client";

const POOL_TYPES: StageType[] = ["POOL_PLAY", "ROUND_ROBIN"];

const conflict = (message: string) => new TRPCError({ code: "CONFLICT", message });

export const stageRouter = router({
  getByEvent: publicProcedure
    .input(z.object({ eventId: z.string() }))
    .query(({ ctx, input }) =>
      ctx.prisma.stage.findMany({
        where: { eventId: input.eventId, event: visibleEvent(ctx.userId) },
        include: { pools: { include: { teams: { include: { team: { omit: { inviteCode: true } } } } } } },
        orderBy: { order: "asc" },
      })
    ),

  // New stages go at the end; use reorder to move them.
  create: protectedProcedure
    .input(
      z.object({
        eventId: z.string(),
        name: z.string().min(1),
        type: z.nativeEnum(StageType),
        advancementCount: z.number().int().min(1).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      await assertEventOwner(ctx.prisma, ctx.userId, input.eventId);
      const last = await ctx.prisma.stage.aggregate({ where: { eventId: input.eventId }, _max: { order: true } });
      return ctx.prisma.stage.create({ data: { ...input, order: (last._max.order ?? 0) + 1 } });
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1).optional(),
        type: z.nativeEnum(StageType).optional(),
        // Null clears it (the final stage advances no one).
        advancementCount: z.number().int().min(1).nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;
      const stage = await assertStageOwner(ctx.prisma, ctx.userId, id);

      if (data.type && data.type !== stage.type) {
        // Changing format under existing matches or pools would orphan them.
        const matches = await ctx.prisma.match.count({ where: { stageId: id } });
        if (matches > 0) throw conflict("This stage has matches, so its format can't change");
        if (!POOL_TYPES.includes(data.type)) {
          const pools = await ctx.prisma.pool.count({ where: { stageId: id } });
          if (pools > 0) throw conflict("Remove this stage's pools before switching to a bracket format");
        }
      }
      return ctx.prisma.stage.update({ where: { id }, data });
    }),

  // The pools and matches the organizer's page for a stage shows.
  getManaged: protectedProcedure
    .input(z.object({ stageId: z.string() }))
    .query(async ({ ctx, input }) => {
      await assertStageOwner(ctx.prisma, ctx.userId, input.stageId);
      return loadStage(ctx.prisma, input.stageId);
    }),

  // Its name, courts and schedule, which can change at any time, unlike the rest of the format.
  saveDetails: protectedProcedure
    .input(z.object({ stageId: z.string(), name: z.string().trim().min(1).max(60), courtIds: z.array(z.string()).max(200), schedule: scheduleInput.nullable().optional(), timeZone: timeZoneInput.optional(), slots: slotsInput.optional() }))
    .mutation(async ({ ctx, input }) => {
      const { eventId } = await assertStageOwner(ctx.prisma, ctx.userId, input.stageId);
      return ctx.prisma.$transaction((tx) => saveStageDetails(tx, { ...input, eventId }), { timeout: 15_000 });
    }),

  // When its matches would be played with a schedule, before it's saved.
  previewSchedule: protectedProcedure
    .input(z.object({ stageId: z.string(), courtIds: z.array(z.string()).max(200), schedule: scheduleInput, timeZone: timeZoneInput }))
    .query(async ({ ctx, input }) => {
      await assertStageOwner(ctx.prisma, ctx.userId, input.stageId);
      return previewSchedule(ctx.prisma, input);
    }),

  // Who the stage gets once the ones before it finish, for the organizer to check.
  incoming: protectedProcedure
    .input(z.object({ stageId: z.string() }))
    .query(async ({ ctx, input }) => {
      await assertStageOwner(ctx.prisma, ctx.userId, input.stageId);
      const { filled, waitingFor, teams, problem } = await ctx.prisma.$transaction((tx) => loadIncoming(tx, input.stageId));
      return { filled, waitingFor, problem, teams: teams.map(({ teamId, name, from }) => ({ teamId, name, from })) };
    }),

  // Puts the confirmed teams into the stage and makes its pools or bracket.
  fill: protectedProcedure
    .input(z.object({ stageId: z.string(), teamIds: z.array(z.string()).max(512) }))
    .mutation(async ({ ctx, input }) => {
      const { eventId } = await assertStageOwner(ctx.prisma, ctx.userId, input.stageId);
      await ctx.prisma.$transaction((tx) => fillStage(tx, { ...input, eventId }), { timeout: 15_000 });
    }),

  // Undoes fill until a match starts, such as to correct a result in the stage before.
  clear: protectedProcedure
    .input(z.object({ stageId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await assertStageOwner(ctx.prisma, ctx.userId, input.stageId);
      await ctx.prisma.$transaction((tx) => clearStage(tx, input.stageId));
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await assertStageOwner(ctx.prisma, ctx.userId, input.id);
      const games = await ctx.prisma.game.count({ where: { match: { stageId: input.id } } });
      if (games > 0) throw conflict("This stage has recorded games and can't be deleted");
      return ctx.prisma.stage.delete({ where: { id: input.id } });
    }),

  // stageIds lists every stage of the event in its new order.
  reorder: protectedProcedure
    .input(z.object({ eventId: z.string(), stageIds: z.array(z.string()) }))
    .mutation(async ({ ctx, input }) => {
      await assertEventOwner(ctx.prisma, ctx.userId, input.eventId);
      const existing = await ctx.prisma.stage.findMany({ where: { eventId: input.eventId }, select: { id: true } });
      const wanted = new Set(input.stageIds);
      if (wanted.size !== input.stageIds.length || wanted.size !== existing.length || existing.some((s) => !wanted.has(s.id))) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "stageIds must list each of the event's stages exactly once" });
      }

      // (eventId, order) is unique, so park every stage on a negative order first
      // to avoid colliding while they swap places.
      await ctx.prisma.$transaction([
        ...input.stageIds.map((id, i) => ctx.prisma.stage.update({ where: { id }, data: { order: -(i + 1) } })),
        ...input.stageIds.map((id, i) => ctx.prisma.stage.update({ where: { id }, data: { order: i + 1 } })),
      ]);
      return ctx.prisma.stage.findMany({ where: { eventId: input.eventId }, orderBy: { order: "asc" } });
    }),
});
