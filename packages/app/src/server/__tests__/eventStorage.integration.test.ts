// Runs against a real Postgres, as integration.test.ts does: see there for how to set one up.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";

vi.mock("../../lib/prisma", () => ({ prisma: {} }));

import { PrismaClient } from "../../generated/prisma/client";
import { appRouter } from "../root";
import { createCallerFactory, type Context } from "../trpc";

const url = process.env.TEST_DATABASE_URL;
if (url && !/_test(\?|$)/.test(url)) {
  throw new Error("TEST_DATABASE_URL must point at a database whose name ends in _test");
}

describe.skipIf(!url)("event editor storage, against a real database", () => {
  const pool = new Pool({ connectionString: url });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  const as = (userId: string | null) => createCallerFactory(appRouter)({ prisma, userId } as unknown as Context);

  let me: ReturnType<typeof as>;
  let other: ReturnType<typeof as>;
  const users: string[] = [];
  let id: string;
  let eventId: string;
  let venueId: string;
  let courts: string[];

  beforeAll(async () => {
    for (const name of ["Olive", "Otis"]) {
      const user = await prisma.user.create({ data: { email: `${name}-storage-${Date.now()}@test.io`, name: `${name} Test`, firstName: name, lastName: "Test" } });
      users.push(user.id);
    }
    me = as(users[0]!);
    other = as(users[1]!);
  });

  // Each test gets a tournament at a venue with three courts, and one event.
  beforeEach(async () => {
    venueId = (await me.location.create({ name: "Ocean Beach" })).id;
    courts = [];
    for (const n of [1, 2, 3]) courts.push((await me.court.createForLocation({ locationId: venueId, name: `Court ${n}` })).id);
    id = (await me.tournament.create({ name: "Summer Sand Classic" })).id;
    await me.tournament.setLocation({ id, locationId: venueId });
    eventId = (await me.event.create({ tournamentId: id, name: "Quads", teamSize: 4, firstDay: 2, days: 2 })).id;
  });

  afterAll(async () => {
    await prisma.tournament.deleteMany({ where: { ownerId: { in: users } } });
    await prisma.location.deleteMany({ where: { ownerId: { in: users } } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.$disconnect();
  });

  const tournamentCourts = async () => (await prisma.tournamentCourt.findMany({ where: { tournamentId: id } })).map((c) => c.courtId).sort();
  const stage = (order: number, data = {}) => prisma.stage.create({ data: { eventId, order, name: `Stage ${order}`, type: "POOL_PLAY", ...data } });

  it("brings the venue's courts, and swaps them with the venue", async () => {
    expect(await tournamentCourts()).toEqual([...courts].sort());
    await me.event.setCourts({ eventId, courtIds: courts });
    await me.tournament.setStreams({ id, streams: [{ name: "Court 1", url: "https://example.com/1", courtId: courts[0]! }] });

    const next = await me.location.create({ name: "Eastside" });
    const court = await me.court.createForLocation({ locationId: next.id, name: "Court A" });
    await me.tournament.setLocation({ id, locationId: next.id });
    expect(await tournamentCourts()).toEqual([court.id]);
    expect(await prisma.eventCourt.count({ where: { eventId } })).toBe(0);
    expect((await prisma.liveStream.findFirstOrThrow({ where: { tournamentId: id } })).courtId).toBeNull();
    // The old venue still has its courts.
    expect(await prisma.court.count({ where: { locationId: venueId } })).toBe(3);
  });

  it("takes a removed court out of the tournament's events, stages and streams, but not the venue", async () => {
    await me.event.setCourts({ eventId, courtIds: courts });
    const pools = await stage(1);
    await prisma.stageCourt.createMany({ data: courts.map((courtId) => ({ stageId: pools.id, eventId, courtId })) });
    await me.tournament.setStreams({ id, streams: [{ name: "Court 1", url: "https://example.com/1", courtId: courts[0]! }] });

    const kept = await me.tournament.setCourts({ id, courtIds: courts.slice(1) });
    expect(kept.map((c) => c.court.name)).toEqual(["Court 2", "Court 3"]);
    expect(await prisma.eventCourt.count({ where: { eventId } })).toBe(2);
    expect(await prisma.stageCourt.count({ where: { stageId: pools.id } })).toBe(2);
    expect((await prisma.liveStream.findFirstOrThrow({ where: { tournamentId: id } })).courtId).toBeNull();
    expect(await prisma.court.count({ where: { locationId: venueId } })).toBe(3);
    // It can't go back to the event until the tournament uses it again.
    await expect(me.event.setCourts({ eventId, courtIds: courts })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await me.tournament.setCourts({ id, courtIds: courts });
    await me.event.setCourts({ eventId, courtIds: courts });
  });

  it("keeps the event's temporary nets when venue courts change", async () => {
    await me.court.createForEvent({ eventId, name: "Net 1" });
    await me.tournament.setCourts({ id, courtIds: [] });
    await me.tournament.setLocation({ id, locationId: null });
    expect(await prisma.eventCourt.count({ where: { eventId } })).toBe(1);
  });

  it("locks the venue, and a court with a match, once matches need them", async () => {
    await me.event.setCourts({ eventId, courtIds: courts });
    const pools = await stage(1);
    const match = await prisma.match.create({ data: { stageId: pools.id, courtId: courts[0]! } });
    await expect(me.tournament.setCourts({ id, courtIds: courts.slice(1) })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(me.tournament.setLocation({ id, locationId: null })).rejects.toMatchObject({ code: "CONFLICT" });

    await prisma.match.update({ where: { id: match.id }, data: { courtId: null } });
    await me.tournament.setCourts({ id, courtIds: courts.slice(1) });
    await prisma.match.update({ where: { id: match.id }, data: { status: "IN_PROGRESS" } });
    await expect(me.tournament.setLocation({ id, locationId: null })).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("only lets a stage use its own event's courts", async () => {
    await me.event.setCourts({ eventId, courtIds: [courts[0]!] });
    const pools = await stage(1);
    await expect(prisma.stageCourt.create({ data: { stageId: pools.id, eventId, courtId: courts[1]! } })).rejects.toThrow();
    const another = await me.event.create({ tournamentId: id, name: "Doubles", teamSize: 2 });
    await me.event.setCourts({ eventId: another.id, courtIds: courts });
    await expect(prisma.stageCourt.create({ data: { stageId: pools.id, eventId: another.id, courtId: courts[1]! } })).rejects.toThrow();
  });

  it("replaces streams in order, with one per court at most", async () => {
    const main = { name: "Main", url: "https://example.com/main" };
    await me.tournament.setStreams({ id, streams: [main, { ...main, name: "Second" }] });
    const saved = await me.tournament.setStreams({ id, streams: [{ ...main, courtId: courts[2]! }, main] });
    expect(saved.map((s) => [s.order, s.name, s.courtId])).toEqual([[1, "Main", courts[2]], [2, "Main", null]]);
  });

  it("doesn't double streams when two saves land together", async () => {
    const streams = [{ name: "Main", url: "https://example.com/main" }];
    await Promise.all([1, 2, 3].map(() => me.tournament.setStreams({ id, streams })));
    expect(await prisma.liveStream.count({ where: { tournamentId: id } })).toBe(1);
  });

  it("keeps event days, and moves stages off a day that is gone", async () => {
    const bracket = await stage(1, { day: 2 });
    expect(await me.event.getById({ id: eventId })).toMatchObject({ firstDay: 2, days: 2 });
    await me.event.update({ id: eventId, days: 1 });
    expect((await prisma.stage.findUniqueOrThrow({ where: { id: bracket.id } })).day).toBe(1);
  });

  it("links each place of a stage to one other stage", async () => {
    const [pools, gold, silver] = [await stage(1), await stage(2), await stage(3)];
    await prisma.stageLink.create({ data: { fromStageId: pools.id, place: 1, toStageId: gold.id } });
    await expect(prisma.stageLink.create({ data: { fromStageId: pools.id, place: 1, toStageId: silver.id } })).rejects.toThrow();
    await prisma.stage.delete({ where: { id: gold.id } });
    expect(await prisma.stageLink.count({ where: { fromStageId: pools.id } })).toBe(0);
  });

  it("scores each match by its side and round of the bracket", async () => {
    for (let n = 1; n <= 4; n++) await me.team.create({ eventId, name: `Team ${n}`, seed: n });
    await me.event.generateBracket({ eventId, format: "double" });
    const { id: stageId } = await prisma.stage.findFirstOrThrow({ where: { eventId } });
    const matches = async () => Object.fromEntries((await me.match.getByStage({ stageId })).map((m) => [m.bracketKey, m]));
    // No format of its own yet, so the event's.
    expect((await matches())["r1-m1"]!.rules).toEqual({ bestOf: 1, pointsToWin: 25, pointsToWinLastGame: null });

    const matchFormat = {
      sets: 1, pointsToWin: 28,
      losers: { sets: 1, pointsToWin: 15 },
      rounds: [{ side: "winners", roundsFromEnd: 1, sets: 3, pointsToWin: 21, pointsToWinLastGame: 11 }],
    };
    await prisma.stage.update({ where: { id: stageId }, data: { matchFormat } });
    const byKey = await matches();
    expect(["r1-m1", "r2-m1", "gf-m1", "lb-r1-m1"].map((k) => [byKey[k]!.rules.bestOf, byKey[k]!.rules.pointsToWin])).toEqual([[1, 28], [3, 21], [3, 21], [1, 15]]);

    // The server scores to the same rules the page was given.
    for (const key of ["r1-m1", "r1-m2"]) {
      expect((await me.match.recordGame({ matchId: byKey[key]!.id, gameNumber: 1, team1Score: 25, team2Score: 10 })).status).toBe("IN_PROGRESS");
      expect((await me.match.recordGame({ matchId: byKey[key]!.id, gameNumber: 1, team1Score: 28, team2Score: 10 })).status).toBe("COMPLETED");
    }
    expect((await me.match.recordGame({ matchId: byKey["lb-r1-m1"]!.id, gameNumber: 1, team1Score: 15, team2Score: 3 })).status).toBe("COMPLETED");
    expect((await me.match.recordGame({ matchId: byKey["r2-m1"]!.id, gameNumber: 1, team1Score: 21, team2Score: 3 })).status).toBe("IN_PROGRESS");
    expect((await me.match.recordGame({ matchId: byKey["r2-m1"]!.id, gameNumber: 2, team1Score: 21, team2Score: 3 })).status).toBe("COMPLETED");
  });

  it("saves prizes that aren't cash", async () => {
    const payouts = [{ place: 1, amount: 500 }, { place: 2, item: "Medals", label: "Runner-up" }];
    await me.event.update({ id: eventId, payouts });
    expect((await me.event.getById({ id: eventId })).payouts).toEqual(payouts);
  });

  describe("templates", () => {
    const template = {
      name: "Pools to Gold", teamSize: 4, entryCap: 16, days: 2,
      stages: [
        { key: "a", name: "Pools", type: "POOL_PLAY" as const, poolSize: 4, next: [{ place: 1, to: "b" }] },
        { key: "b", name: "Gold", type: "DOUBLE_ELIM" as const, day: 2 },
      ],
    };

    it("belong to the person who saved them", async () => {
      const { id: mine } = await me.template.save(template);
      expect(await other.template.listMine()).toEqual([]);
      await expect(other.template.delete({ id: mine })).rejects.toMatchObject({ code: "NOT_FOUND" });
      const [saved] = await me.template.listMine();
      expect(saved).toMatchObject({ id: mine, name: "Pools to Gold", entryCap: 16, stages: [{ key: "a", next: [{ place: 1, andBelow: false, to: "b" }] }, { key: "b" }] });
      await me.template.delete({ id: mine });
      expect(await me.template.listMine()).toEqual([]);
    });

    it("are replaced by saving under the same name, in any case", async () => {
      const first = await me.template.save(template);
      const second = await me.template.save({ ...template, name: "POOLS TO GOLD", entryCap: 24 });
      expect(second.id).toBe(first.id);
      expect(await me.template.listMine()).toMatchObject([{ name: "POOLS TO GOLD", entryCap: 24 }]);
      // Someone else can use the name too.
      expect((await other.template.save(template)).id).not.toBe(first.id);
    });

    it("need an account", async () => {
      const visitor = as(null);
      await expect(visitor.template.listMine()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      await expect(visitor.template.save(template)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      await expect(visitor.template.delete({ id: "x" })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    });
  });
});
