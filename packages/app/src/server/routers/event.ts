import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure, publicProcedure } from "../trpc";
import { assertEventOwner, assertTournamentOwner } from "../ownership";
import { stagesInput } from "../../lib/eventFormat";
import { loadManagedEvent } from "../eventManage";
import { loadEventPage } from "../eventPage";
import { loadProgress } from "../eventProgress";
import { assertNothingFilled } from "../teamAdmin";
import { loadFormat, saveFormat, saveFormatInput } from "../formatSave";
import { advanceTournament, conflict, lockEvent, notFound, promoteWaitlist } from "../registration";
import { shiftMatches } from "../schedule";
import { payoutsInput, readPayouts, type Payout } from "../../lib/payouts";
import { Prisma } from "../../generated/prisma/client";

// A best-of series needs an odd number of games so it can't end level.
const bestOf = z.number().int().min(1).max(7).refine((n) => n % 2 === 1, "bestOf must be odd");

const settings = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  // players per team: 2=doubles, 4=quads, 6=sixes
  teamSize: z.number().int().min(1),
  entryCap: z.number().int().min(1).optional(),
  bestOf: bestOf.optional(),
  pointsToWin: z.number().int().min(1).optional(),
  pointsToWinLastGame: z.number().int().min(1).optional(),
  payouts: payoutsInput.optional(),
  // The day of the tournament it starts on, from 1, and how many days it runs
  firstDay: z.number().int().min(1).max(31).optional(),
  days: z.number().int().min(1).max(31).optional(),
});

// Leaves the column alone when prizes weren't sent, and empties it for null or no prizes.
const payoutsData = (payouts: Payout[] | null | undefined) =>
  payouts === undefined ? undefined : payouts?.length ? payouts : Prisma.DbNull;

// What saving an event returns. Not the whole row: the type of its JSON column is deep
// enough to hit TypeScript's instantiation limit in the client.
const saved = { id: true, entryCap: true } as const;

export const eventRouter = router({
  // A narrow select, not an include: Prisma's inferred type for the nested include is
  // deep enough to hit TypeScript's instantiation limit in the client.
  getById: publicProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const event = await ctx.prisma.event.findUniqueOrThrow({
        where: { id: input.id },
        select: {
          id: true,
          name: true,
          description: true,
          teamSize: true,
          entryCap: true,
          status: true,
          bestOf: true,
          pointsToWin: true,
          pointsToWinLastGame: true,
          payouts: true,
          firstDay: true,
          days: true,
          tournament: { select: { id: true, name: true, ownerId: true } },
          stages: {
            orderBy: { order: "asc" },
            select: { id: true, name: true, order: true, type: true, advancementCount: true, pools: { select: { id: true, name: true } } },
          },
          courts: { select: { court: { select: { id: true, name: true, surface: true } } } },
          _count: { select: { teams: true } },
        },
      });
      // A draft is its organizer's alone. Anyone else gets the same answer as for a missing one.
      if (event.status === "DRAFT" && event.tournament.ownerId !== ctx.userId) throw notFound("Event not found");
      return { ...event, payouts: readPayouts(event.payouts) };
    }),

  // Everything its public pages show: the overview and a page for each stage.
  getPage: publicProcedure.input(z.object({ id: z.string() })).query(({ ctx, input }) => loadEventPage(ctx.prisma, input.id, ctx.userId)),

  create: protectedProcedure
    // Its stages can come with it, from a template or a simple format.
    .input(settings.extend({ tournamentId: z.string(), stages: stagesInput.optional() }))
    .mutation(async ({ ctx, input: { stages, ...input } }) => {
      await assertTournamentOwner(ctx.prisma, ctx.userId, input.tournamentId);
      return ctx.prisma.$transaction(async (tx) => {
        const event = await tx.event.create({ data: { ...input, payouts: payoutsData(input.payouts) }, select: saved });
        // It starts with every court the tournament uses.
        const courts = await tx.tournamentCourt.findMany({ where: { tournamentId: input.tournamentId }, select: { courtId: true } });
        await tx.eventCourt.createMany({ data: courts.map((c) => ({ eventId: event.id, courtId: c.courtId })) });
        if (stages?.length) await saveFormat(tx, { eventId: event.id, stages, courts: [] });
        return event;
      }, { timeout: 15_000 });
    }),

  update: protectedProcedure
    .input(
      settings.partial().extend({
        id: z.string(),
        // Null clears an optional setting.
        description: z.string().nullable().optional(),
        entryCap: z.number().int().min(1).nullable().optional(),
        pointsToWinLastGame: z.number().int().min(1).nullable().optional(),
        payouts: payoutsInput.nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { id, payouts, ...rest } = input;
      const data = { ...rest, payouts: payoutsData(payouts) };
      await assertEventOwner(ctx.prisma, ctx.userId, id);
      if (data.description !== undefined) data.description = data.description?.trim() || null;
      if (data.entryCap === undefined && data.days === undefined && data.teamSize === undefined && data.firstDay === undefined) return ctx.prisma.event.update({ where: { id }, data, select: saved });

      return ctx.prisma.$transaction(async (tx) => {
        await lockEvent(tx, id);
        if (data.entryCap !== undefined || data.teamSize !== undefined) await assertNothingFilled(tx, id, "the size of the event");
        const moves = data.firstDay !== undefined || data.days !== undefined;
        const old = moves ? await tx.event.findUniqueOrThrow({ where: { id }, select: { firstDay: true, stages: { select: { id: true, day: true } } } }) : null;
        const event = await tx.event.update({ where: { id }, data, select: saved });
        // Matches move with their event's first day, at the same times.
        if (old && data.firstDay !== undefined) await shiftMatches(tx, { stage: { eventId: id } }, { days: data.firstDay - old.firstDay });
        // A new cap can free places, so move waitlisted teams up under the registration lock.
        if (data.entryCap !== undefined) await promoteWaitlist(tx, id, event.entryCap);
        // Stages on a day the event no longer has move to its last one.
        if (old && data.days !== undefined) {
          for (const s of old.stages) if (s.day > data.days) await shiftMatches(tx, { stageId: s.id }, { days: data.days - s.day });
          await tx.stage.updateMany({ where: { eventId: id, day: { gt: data.days } }, data: { day: data.days } });
        }
        return event;
      });
    }),

  // What the organizer's own pages show, which nobody else can open.
  getManaged: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      await assertEventOwner(ctx.prisma, ctx.userId, input.id);
      return loadManagedEvent(ctx.prisma, input.id);
    }),

  // The event's stages and how they connect, for the organizer's editor.
  getFormat: protectedProcedure
    .input(z.object({ eventId: z.string() }))
    .query(async ({ ctx, input }) => {
      await assertEventOwner(ctx.prisma, ctx.userId, input.eventId);
      return loadFormat(ctx.prisma, input.eventId);
    }),

  // Pools, brackets and scores so far, for the organizer's canvas.
  getProgress: protectedProcedure
    .input(z.object({ eventId: z.string() }))
    .query(async ({ ctx, input }) => {
      await assertEventOwner(ctx.prisma, ctx.userId, input.eventId);
      return loadProgress(ctx.prisma, input.eventId);
    }),

  // Saves every stage at once, until the first one has its matches.
  saveFormat: protectedProcedure.input(saveFormatInput).mutation(async ({ ctx, input }) => {
    await assertEventOwner(ctx.prisma, ctx.userId, input.eventId);
    return ctx.prisma.$transaction((tx) => saveFormat(tx, input), { timeout: 15_000 });
  }),

  // Shows the event to everyone, or hides it again. It is a step of its own, so people can
  // see an event before they can sign up. Once registration has opened, teams may have
  // signed up, so it stays published.
  setPublished: protectedProcedure
    .input(z.object({ id: z.string(), published: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      await assertEventOwner(ctx.prisma, ctx.userId, input.id);
      return ctx.prisma.$transaction(async (tx) => {
        const event = await lockEvent(tx, input.id);
        const set = (status: "DRAFT" | "PUBLISHED") => tx.event.update({ where: { id: input.id }, data: { status }, select: { id: true, status: true } });
        if (input.published) {
          await advanceTournament(tx, event.tournamentId, "PUBLISHED");
          return event.status === "DRAFT" ? set("PUBLISHED") : { id: event.id, status: event.status };
        }
        if (event.status !== "PUBLISHED" && event.status !== "DRAFT") throw conflict("Registration has opened, so the event stays published");
        const updated = await set("DRAFT");
        // Without an event to show, the tournament is a draft again too.
        await tx.tournament.updateMany({ where: { id: event.tournamentId, status: "PUBLISHED", events: { every: { status: "DRAFT" } } }, data: { status: "DRAFT" } });
        return updated;
      });
    }),

  // Opens or closes registration, which publishes the event if it wasn't. Once the bracket exists the event has moved on, and
  // registration can't be reopened.
  setRegistration: protectedProcedure
    .input(z.object({ id: z.string(), open: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      await assertEventOwner(ctx.prisma, ctx.userId, input.id);
      return ctx.prisma.$transaction(async (tx) => {
        const event = await lockEvent(tx, input.id);
        if (event.status === "IN_PROGRESS" || event.status === "COMPLETED") {
          throw conflict("The bracket has been made, so registration can't change");
        }
        const status = input.open ? "REGISTRATION" : "SEEDING";
        if (!input.open && event.status !== "REGISTRATION") throw conflict("Registration isn't open");
        const updated =
          event.status === status
            ? { id: event.id, status: event.status }
            : await tx.event.update({ where: { id: input.id }, data: { status }, select: { id: true, status: true } });
        if (input.open) await advanceTournament(tx, event.tournamentId, "REGISTRATION");
        return updated;
      });
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await assertEventOwner(ctx.prisma, ctx.userId, input.id);
      const games = await ctx.prisma.game.count({ where: { match: { stage: { eventId: input.id } } } });
      if (games > 0) {
        throw new TRPCError({ code: "CONFLICT", message: "This event has recorded games and can't be deleted" });
      }
      return ctx.prisma.event.delete({ where: { id: input.id } });
    }),

  // Sets which of the tournament's courts the event uses. Temporary courts are managed
  // through the court router and are left alone here.
  setCourts: protectedProcedure
    .input(z.object({ eventId: z.string(), courtIds: z.array(z.string()) }))
    .mutation(async ({ ctx, input }) => {
      await assertEventOwner(ctx.prisma, ctx.userId, input.eventId);
      const courtIds = [...new Set(input.courtIds)];

      // Every court must be one the tournament uses, at a venue the caller owns.
      const usable = await ctx.prisma.court.count({
        where: {
          id: { in: courtIds },
          location: { ownerId: ctx.userId },
          tournamentCourts: { some: { tournament: { events: { some: { id: input.eventId } } } } },
        },
      });
      if (usable !== courtIds.length) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Courts must be ones this tournament uses" });
      }

      // A court that already has matches at this event can't be dropped.
      const inUse = await ctx.prisma.match.count({
        where: {
          stage: { eventId: input.eventId },
          court: { locationId: { not: null } },
          courtId: { notIn: courtIds },
        },
      });
      if (inUse > 0) {
        throw new TRPCError({ code: "CONFLICT", message: "Some courts being removed have matches assigned" });
      }

      await ctx.prisma.$transaction([
        ctx.prisma.eventCourt.deleteMany({
          where: { eventId: input.eventId, court: { locationId: { not: null } }, courtId: { notIn: courtIds } },
        }),
        ctx.prisma.eventCourt.createMany({
          data: courtIds.map((courtId) => ({ eventId: input.eventId, courtId })),
          skipDuplicates: true,
        }),
      ]);
      return ctx.prisma.eventCourt.findMany({ where: { eventId: input.eventId }, include: { court: true } });
    }),
});
