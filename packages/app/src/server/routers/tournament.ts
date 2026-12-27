import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure, publicProcedure } from "../trpc";
import { assertLocationOwner, assertTournamentOwner } from "../ownership";
import { formattedTextMaxLength } from "@volleyxp/core";
import { readPayouts } from "../../lib/payouts";
import { assertDates, day, loadManaged, tournamentName, updateInput, updateTournament, venueMatches } from "../tournamentManage";
import { fromDay } from "../../lib/days";
import { TournamentStatus, type Prisma } from "../../generated/prisma/client";

// Public responses never include the owner's email.
const publicOwner = { select: { id: true, name: true } } as const;

const conflict = (message: string) => new TRPCError({ code: "CONFLICT", message });
const badRequest = (message: string) => new TRPCError({ code: "BAD_REQUEST", message });

const stream = z.object({
  name: z.string().trim().min(1).max(80),
  // Shown to everyone as a link, so only web addresses.
  url: z.url({ protocol: /^https?$/ }).max(500),
  // Null for the whole tournament
  courtId: z.string().nullable().default(null),
});

// Holds the tournament's row until the transaction ends, so two saves take turns.
const lock = (tx: Prisma.TransactionClient, id: string) => tx.$queryRaw`SELECT id FROM "Tournament" WHERE id = ${id} FOR UPDATE`;

// Takes every venue court but these out of the tournament, and so out of its events
// (whose stages follow by cascade) and its streams.
async function dropCourts(tx: Prisma.TransactionClient, tournamentId: string, keep: string[]) {
  await tx.eventCourt.deleteMany({
    where: { event: { tournamentId }, court: { locationId: { not: null } }, courtId: { notIn: keep } },
  });
  await tx.liveStream.updateMany({ where: { tournamentId, courtId: { notIn: keep } }, data: { courtId: null } });
  await tx.tournamentCourt.deleteMany({ where: { tournamentId, courtId: { notIn: keep } } });
}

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

  // Links the tournament to one of the caller's venues, with all of its courts, or
  // clears it with null. Its events lose the old venue's courts, so it can't change once
  // a match has started or has been given one of them.
  setLocation: protectedProcedure
    .input(z.object({ id: z.string(), locationId: z.string().nullable() }))
    .mutation(async ({ ctx, input }) => {
      await assertTournamentOwner(ctx.prisma, ctx.userId, input.id);
      if (input.locationId) await assertLocationOwner(ctx.prisma, ctx.userId, input.locationId);
      return ctx.prisma.$transaction(async (tx) => {
        await lock(tx, input.id);
        const before = await tx.tournament.findUniqueOrThrow({ where: { id: input.id } });
        // Choosing the same venue again keeps the courts as they are.
        if (before.locationId === input.locationId) return before;

        const stuck = await tx.match.count({ where: venueMatches(input.id) });
        if (stuck > 0) throw conflict("Matches have started or have courts, so the venue can't change");

        await dropCourts(tx, input.id, []);
        const tournament = await tx.tournament.update({ where: { id: input.id }, data: { locationId: input.locationId } });
        if (input.locationId) {
          const courts = await tx.court.findMany({ where: { locationId: input.locationId }, select: { id: true } });
          await tx.tournamentCourt.createMany({ data: courts.map((c) => ({ tournamentId: input.id, courtId: c.id })) });
        }
        return tournament;
      });
    }),

  // Sets which of its venue's courts the tournament uses. One left out stays at the
  // venue, but the tournament's events, stages and streams let go of it.
  setCourts: protectedProcedure
    .input(z.object({ id: z.string(), courtIds: z.array(z.string()).max(200) }))
    .mutation(async ({ ctx, input }) => {
      await assertTournamentOwner(ctx.prisma, ctx.userId, input.id);
      const courtIds = [...new Set(input.courtIds)];
      return ctx.prisma.$transaction(async (tx) => {
        await lock(tx, input.id);
        const { locationId } = await tx.tournament.findUniqueOrThrow({ where: { id: input.id }, select: { locationId: true } });
        const atVenue = locationId ? await tx.court.count({ where: { id: { in: courtIds }, locationId } }) : 0;
        if (atVenue !== courtIds.length) throw badRequest("Courts must be at the tournament's venue");

        const inUse = await tx.match.count({
          where: { stage: { event: { tournamentId: input.id } }, court: { locationId: { not: null } }, courtId: { notIn: courtIds } },
        });
        if (inUse > 0) throw conflict("Some courts being removed have matches assigned");

        await dropCourts(tx, input.id, courtIds);
        await tx.tournamentCourt.createMany({ data: courtIds.map((courtId) => ({ tournamentId: input.id, courtId })), skipDuplicates: true });
        return tx.tournamentCourt.findMany({ where: { tournamentId: input.id }, include: { court: true }, orderBy: { court: { name: "asc" } } });
      });
    }),

  // Replaces the tournament's live streams with this list, in this order.
  setStreams: protectedProcedure
    .input(z.object({ id: z.string(), streams: z.array(stream).max(50) }))
    .mutation(async ({ ctx, input }) => {
      await assertTournamentOwner(ctx.prisma, ctx.userId, input.id);
      const courtIds = input.streams.flatMap((s) => s.courtId ?? []);
      if (new Set(courtIds).size !== courtIds.length) throw badRequest("Each court can have only one stream");
      return ctx.prisma.$transaction(async (tx) => {
        await lock(tx, input.id);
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
