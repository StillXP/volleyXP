import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure, publicProcedure } from "../trpc";
import { assertLocationOwner, assertTournamentOwner } from "../ownership";
import { formattedTextMaxLength } from "@volleyxp/core";
import { readPayouts } from "../../lib/payouts";
import { assertDates, day, loadManaged, tournamentName, updateInput, updateTournament } from "../tournamentManage";
import { fromDay } from "../../lib/days";
import { addCourts, addCourtsInput, courtPlanInput, lockTournament, moveToVenue, saveCourtPlan } from "../tournamentCourts";
import { TournamentStatus } from "../../generated/prisma/client";

// Public responses never include the owner's email.
const publicOwner = { select: { id: true, name: true } } as const;

const badRequest = (message: string) => new TRPCError({ code: "BAD_REQUEST", message });

const stream = z.object({
  name: z.string().trim().min(1).max(80),
  // Shown to everyone as a link, so only web addresses.
  url: z.url({ protocol: /^https?$/ }).max(500),
  // Null for the whole tournament
  courtId: z.string().nullable().default(null),
});

export const tournamentRouter = router({
  getAll: publicProcedure.query(({ ctx }) =>
    ctx.prisma.tournament.findMany({
      include: { owner: publicOwner, location: true, events: true },
      orderBy: { createdAt: "desc" },
    })
  ),

  // What the public home page lists: tournaments that have been opened up, so not drafts
  // and not cancelled ones, soonest-dated first. A narrow select, with only the owner's
  // id and name.
  listPublic: publicProcedure.query(({ ctx }) =>
    ctx.prisma.tournament.findMany({
      where: { status: { notIn: ["DRAFT", "CANCELLED"] } },
      orderBy: [{ startDate: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      take: 24,
      select: {
        id: true,
        name: true,
        status: true,
        startDate: true,
        owner: publicOwner,
        location: { select: { name: true } },
        _count: { select: { events: true } },
      },
    })
  ),

  // Just what the dashboard lists. A select, not an include: with every event column,
  // the type is deep enough to hit TypeScript's instantiation limit in the client.
  getMine: protectedProcedure.query(({ ctx }) =>
    ctx.prisma.tournament.findMany({
      where: { ownerId: ctx.userId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        status: true,
        events: { orderBy: { createdAt: "asc" }, select: { id: true, name: true } },
      },
    })
  ),

  // A narrow select, like event.getById: just what a tournament page shows, with team
  // counts rather than every team, and only the owner's id and name.
  getById: publicProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const tournament = await ctx.prisma.tournament.findUniqueOrThrow({
        where: { id: input.id },
        select: {
          id: true,
          name: true,
          description: true,
          status: true,
          startDate: true,
          endDate: true,
          owner: publicOwner,
          location: { select: { id: true, name: true, address: true } },
          events: {
            orderBy: { createdAt: "asc" },
            select: { id: true, name: true, teamSize: true, bestOf: true, entryCap: true, status: true, payouts: true, _count: { select: { teams: true } } },
          },
        },
      });
      return { ...tournament, events: tournament.events.map((e) => ({ ...e, payouts: readPayouts(e.payouts) })) };
    }),

  // What the organizer's own pages show, which nobody else can open.
  getManaged: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      await assertTournamentOwner(ctx.prisma, ctx.userId, input.id);
      return loadManaged(ctx.prisma, input.id);
    }),

  create: protectedProcedure
    .input(
      z.object({
        name: tournamentName,
        description: z.string().max(formattedTextMaxLength).optional(),
        startDate: day.optional(),
        endDate: day.optional(),
        // One of the caller's venues, whose courts come with it.
        locationId: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { startDate, endDate, locationId, ...rest } = input;
      assertDates(startDate ?? null, endDate ?? null);
      if (locationId) await assertLocationOwner(ctx.prisma, ctx.userId, locationId);
      const courts = locationId ? await ctx.prisma.court.findMany({ where: { locationId }, select: { id: true } }) : [];
      return ctx.prisma.tournament.create({
        data: {
          ...rest,
          ownerId: ctx.userId,
          ...(startDate && { startDate: fromDay(startDate) }),
          ...(endDate && { endDate: fromDay(endDate) }),
          ...(locationId && { locationId, courts: { create: courts.map((c) => ({ courtId: c.id })) } }),
        },
      });
    }),

  // Saves the name, dates or description, whichever are sent.
  update: protectedProcedure.input(updateInput).mutation(async ({ ctx, input }) => {
    await assertTournamentOwner(ctx.prisma, ctx.userId, input.id);
    await ctx.prisma.$transaction((tx) => updateTournament(tx, input));
  }),

  // Moves the tournament to one of the caller's venues, or to none with null. It can't
  // change once a match has started or has been given one of the venue's courts.
  setLocation: protectedProcedure
    .input(z.object({ id: z.string(), locationId: z.string().nullable() }))
    .mutation(async ({ ctx, input }) => {
      await assertTournamentOwner(ctx.prisma, ctx.userId, input.id);
      if (input.locationId) await assertLocationOwner(ctx.prisma, ctx.userId, input.locationId);
      return ctx.prisma.$transaction((tx) => moveToVenue(tx, input.id, input.locationId));
    }),

  // Which of the venue's courts the tournament uses, and which of those each event does.
  setCourts: protectedProcedure.input(courtPlanInput).mutation(async ({ ctx, input }) => {
    await assertTournamentOwner(ctx.prisma, ctx.userId, input.id);
    await ctx.prisma.$transaction((tx) => saveCourtPlan(tx, input), { timeout: 15_000 });
  }),

  // Adds numbered courts to the tournament's venue, and to the tournament.
  addCourts: protectedProcedure.input(addCourtsInput).mutation(async ({ ctx, input }) => {
    await assertTournamentOwner(ctx.prisma, ctx.userId, input.id);
    return ctx.prisma.$transaction((tx) => addCourts(tx, input));
  }),

  // Replaces the tournament's live streams with this list, in this order.
  setStreams: protectedProcedure
    .input(z.object({ id: z.string(), streams: z.array(stream).max(50) }))
    .mutation(async ({ ctx, input }) => {
      await assertTournamentOwner(ctx.prisma, ctx.userId, input.id);
      const courtIds = input.streams.flatMap((s) => s.courtId ?? []);
      if (new Set(courtIds).size !== courtIds.length) throw badRequest("Each court can have only one stream");
      return ctx.prisma.$transaction(async (tx) => {
        await lockTournament(tx, input.id);
        const used = await tx.tournamentCourt.count({ where: { tournamentId: input.id, courtId: { in: courtIds } } });
        if (used !== courtIds.length) throw badRequest("Streams can only be linked to the tournament's courts");
        await tx.liveStream.deleteMany({ where: { tournamentId: input.id } });
        await tx.liveStream.createMany({ data: input.streams.map((s, i) => ({ ...s, tournamentId: input.id, order: i + 1 })) });
        return tx.liveStream.findMany({ where: { tournamentId: input.id }, orderBy: { order: "asc" } });
      });
    }),

  // The description, in Markdown, written by the tournament's admins (Squilp's 0150).
  // Clearing it stores nothing rather than an empty string.
  setDescription: protectedProcedure
    .input(z.object({ id: z.string(), description: z.string().max(formattedTextMaxLength) }))
    .mutation(async ({ ctx, input }) => {
      await assertTournamentOwner(ctx.prisma, ctx.userId, input.id);
      const description = input.description.trim();
      return ctx.prisma.tournament.update({
        where: { id: input.id },
        data: { description: description || null },
        select: { id: true, description: true },
      });
    }),

  updateStatus: protectedProcedure
    .input(z.object({ id: z.string(), status: z.nativeEnum(TournamentStatus) }))
    .mutation(async ({ ctx, input }) => {
      await assertTournamentOwner(ctx.prisma, ctx.userId, input.id);
      return ctx.prisma.tournament.update({
        where: { id: input.id },
        data: { status: input.status },
      });
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await assertTournamentOwner(ctx.prisma, ctx.userId, input.id);
      return ctx.prisma.tournament.delete({ where: { id: input.id } });
    }),
});
