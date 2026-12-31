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

describe.skipIf(!url)("organizer actions, against a real database", () => {
  const prisma = new PrismaClient({ adapter: new PrismaPg(new Pool({ connectionString: url })) });
  const as = (userId: string | null) => createCallerFactory(appRouter)({ prisma, userId } as unknown as Context);
  type Caller = ReturnType<typeof as>;

  let me: Caller;
  let other: Caller;
  const users: string[] = [];
  let tournamentId: string;
  let eventId: string;

  beforeAll(async () => {
    for (const name of ["Opal", "Omar"]) {
      const user = await prisma.user.create({ data: { email: `${name}-organizer-${Date.now()}@test.io`, name: `${name} Test`, firstName: name, lastName: "Test" } });
      users.push(user.id);
    }
    me = as(users[0]!);
    other = as(users[1]!);
  });

  beforeEach(async () => {
    tournamentId = (await me.tournament.create({ name: "Summer Sand Classic" })).id;
    eventId = (await me.event.create({ tournamentId, name: "Quads", teamSize: 4, entryCap: 8, days: 2 })).id;
  });

  afterAll(async () => {
    await prisma.tournament.deleteMany({ where: { ownerId: { in: users } } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.$disconnect();
  });

  const addTeams = async (count: number, waiting = 0) => {
    await prisma.team.createMany({
      data: Array.from({ length: count + waiting }, (_, i) => ({
        eventId, name: `T${i + 1}`, status: i < count ? ("REGISTERED" as const) : ("WAITLISTED" as const), createdAt: new Date(2026, 0, 1, 0, i),
      })),
    });
  };
  const teams = async () => (await me.team.getByEvent({ eventId })).filter((t) => t.status === "REGISTERED");
  const order = async () => (await teams()).map((t) => t.name).join(" ");
  const idOf = async (name: string) => (await prisma.team.findFirstOrThrow({ where: { eventId, name } })).id;
  const fill = async (stageId: string) => {
    const { teams } = await me.stage.incoming({ stageId });
    await me.stage.fill({ stageId, teamIds: teams.map((t) => t.teamId) });
  };

  const pools = { key: "a", name: "Pools", type: "POOL_PLAY" as const, poolSize: 4, matchFormat: { sets: 2 as const, pointsToWin: 21 }, next: [{ place: 1, to: "b" }, { place: 2, to: "b" }] };
  const gold = { key: "b", name: "Gold", type: "DOUBLE_ELIM" as const, day: 2, matchFormat: { sets: 3 as const, pointsToWin: 21, losers: { sets: 1 as const, pointsToWin: 28 } } };

  describe("saving a format", () => {
    it("reads back what was saved", async () => {
      const { stages } = await me.event.saveFormat({ eventId, stages: [pools, gold] });
      const [a, b] = stages.map((s) => s.id);
      expect(stages.map((s) => s.key)).toEqual(["a", "b"]);
      expect(await me.event.getFormat({ eventId })).toEqual({
        teamSize: 4, entryCap: 8, days: 2, courts: [], schedules: [], filled: [], rules: { bestOf: 1, pointsToWin: 25, pointsToWinLastGame: null },
        stages: [
          { ...pools, key: a, day: 1, next: [{ place: 1, andBelow: false, to: b }, { place: 2, andBelow: false, to: b }] },
          { ...gold, key: b, poolSize: null, next: [] },
        ],
      });
    });

    it("keeps a stage's id through edits, reordering, adding and removing", async () => {
      const first = await me.event.saveFormat({ eventId, stages: [pools, gold, { key: "c", name: "Silver", type: "SINGLE_ELIM" }] });
      const [a, b, c] = first.stages.map((s) => s.id) as [string, string, string];
      const again = await me.event.saveFormat({
        eventId,
        stages: [
          { key: c, name: "Play-in", type: "SINGLE_ELIM", next: [{ place: 1, to: a }] },
          { ...pools, key: a, next: [{ place: 1, to: "new" }] },
          { key: "new", name: "Final", type: "SINGLE_ELIM" },
        ],
      });
      expect(again.stages.slice(0, 2).map((s) => s.id)).toEqual([c, a]);
      const saved = await me.event.getFormat({ eventId });
      expect(saved.stages.map((s) => s.name)).toEqual(["Play-in", "Pools", "Final"]);
      expect(await prisma.stage.count({ where: { id: b } })).toBe(0);
      expect(await prisma.stageLink.count({ where: { fromStage: { eventId } } })).toBe(2);
      // Saving what was read changes nothing.
      await me.event.saveFormat({ eventId, stages: saved.stages });
      expect(await me.event.getFormat({ eventId })).toEqual(saved);
    });

    it("applies a template's sizes with its stages, moving waiting teams up", async () => {
      await addTeams(8, 2);
      await me.event.saveFormat({ eventId, stages: [{ ...gold, day: 3 }], days: 3, teamSize: 2, entryCap: 9 });
      expect(await me.event.getFormat({ eventId })).toMatchObject({ days: 3, teamSize: 2, entryCap: 9 });
      expect(await order()).toBe("T1 T2 T3 T4 T5 T6 T7 T8 T9");
    });

    it("takes the team limit away again when an applied template is undone", async () => {
      await me.event.update({ id: eventId, entryCap: null });
      await me.event.saveFormat({ eventId, stages: [gold], entryCap: 8 });
      await addTeams(8, 1);
      await me.event.saveFormat({ eventId, stages: [pools, gold], entryCap: null });
      expect((await me.event.getFormat({ eventId })).entryCap).toBeNull();
      expect(await teams()).toHaveLength(9);
    });

    it("saves all of it or none", async () => {
      await me.event.saveFormat({ eventId, stages: [pools, gold] });
      const before = await me.event.getFormat({ eventId });
      await expect(me.event.saveFormat({ eventId, days: 1, entryCap: 32, stages: [gold] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(await me.event.getFormat({ eventId })).toEqual(before);
    });

    it("limits a stage to the event's courts", async () => {
      const court = await me.court.createForEvent({ eventId, name: "Net 1" });
      const second = await me.event.create({ tournamentId, name: "Doubles", teamSize: 2 });
      const elsewhere = await me.court.createForEvent({ eventId: second.id, name: "Net 9" });
      const save = (courtId: string, key = "a") => me.event.saveFormat({ eventId, stages: [pools, gold], courts: [{ key, courtIds: [courtId] }] });
      await expect(save(elsewhere.id)).rejects.toMatchObject({ code: "BAD_REQUEST" });
      await expect(save(court.id, "nowhere")).rejects.toMatchObject({ code: "BAD_REQUEST" });
      const { stages } = await save(court.id);
      expect((await me.event.getFormat({ eventId })).courts).toEqual([{ key: stages[0]!.id, courtIds: [court.id] }]);
    });

    it("keeps the id a new stage was made with, also when a deleted one is put back", async () => {
      const key = crypto.randomUUID();
      const stages = [{ ...pools, next: [] }, { ...gold, key }];
      const saved = await me.event.saveFormat({ eventId, stages });
      expect(saved.stages[1]).toEqual({ key, id: key });
      await me.event.saveFormat({ eventId, stages: [{ ...pools, key: saved.stages[0]!.id, next: [] }] });
      expect(await prisma.stage.count({ where: { id: key } })).toBe(0);
      expect((await me.event.saveFormat({ eventId, stages: [{ ...gold, key }] })).stages[0]!.id).toBe(key);
    });

    it("can't take over another event's stage by using its id", async () => {
      const second = await me.event.create({ tournamentId, name: "Doubles", teamSize: 2 });
      const theirs = (await me.event.saveFormat({ eventId: second.id, stages: [{ ...gold, day: 1 }] })).stages[0]!.id;
      const mine = (await me.event.saveFormat({ eventId, stages: [{ ...gold, key: theirs }] })).stages[0]!.id;
      expect(mine).not.toBe(theirs);
      expect(await prisma.stage.findUniqueOrThrow({ where: { id: theirs } })).toMatchObject({ eventId: second.id });
    });

    it("locks once a stage has its matches, until it is cleared", async () => {
      await addTeams(8);
      const { stages } = await me.event.saveFormat({ eventId, stages: [pools, gold] });
      await fill(stages[0]!.id);
      const saved = await me.event.getFormat({ eventId });
      expect(saved.filled).toEqual([stages[0]!.id]);
      await expect(me.event.saveFormat({ eventId, stages: saved.stages })).rejects.toMatchObject({ code: "CONFLICT", message: "Pools already has its matches, so the event's format can't change" });
      await me.stage.clear({ stageId: stages[0]!.id });
      await me.event.saveFormat({ eventId, stages: [] });
      expect((await me.event.getFormat({ eventId })).stages).toEqual([]);
    });
  });

  describe("teams", () => {
    it("are listed in the order they would be seeded", async () => {
      await prisma.team.createMany({ data: ["Zed", "Abe"].map((name, i) => ({ eventId, name, createdAt: new Date(2026, 0, 1, 0, i) })) });
      expect(await order()).toBe("Zed Abe");
    });

    it("leave their places to the teams waiting longest, seeded last", async () => {
      await addTeams(8, 3);
      const { promoted } = await me.team.remove({ eventId, teamIds: [await idOf("T2"), await idOf("T5")] });
      expect(promoted).toEqual([await idOf("T9"), await idOf("T10")]);
      expect((await teams()).map((t) => [t.name, t.seed])).toEqual(["T1", "T3", "T4", "T6", "T7", "T8", "T9", "T10"].map((name, i) => [name, i + 1]));
      // Removing one that is waiting moves nobody.
      expect((await me.team.delete({ id: await idOf("T11") })).promoted).toEqual([]);
    });

    it("are added by hand, or to the waitlist when the event is full", async () => {
      await addTeams(7);
      expect((await me.team.create({ eventId, name: "  Walk/Ups " })).status).toBe("REGISTERED");
      expect(await order()).toBe("T1 T2 T3 T4 T5 T6 T7 Walk/Ups");
      const [a, b] = await Promise.all(["Late/One", "Late/Two"].map((name) => me.team.create({ eventId, name })));
      expect([a!.status, b!.status]).toEqual(["WAITLISTED", "WAITLISTED"]);
      expect(JSON.stringify(a)).not.toContain("inviteCode");
    });

    it("are removed together or not at all, and only from the caller's event", async () => {
      await addTeams(4);
      const second = await me.event.create({ tournamentId, name: "Doubles", teamSize: 2 });
      const elsewhere = await me.team.create({ eventId: second.id, name: "Elsewhere" });
      await expect(me.team.remove({ eventId, teamIds: [await idOf("T1"), elsewhere.id] })).rejects.toMatchObject({ code: "NOT_FOUND" });
      expect(await order()).toBe("T1 T2 T3 T4");
    });

    it("move to a seed, shifting the ones between", async () => {
      await addTeams(5, 1);
      await me.team.moveSeed({ id: await idOf("T5"), seed: 2 });
      expect(await order()).toBe("T1 T5 T2 T3 T4");
      await me.team.moveSeed({ id: await idOf("T1"), seed: 5 });
      expect(await order()).toBe("T5 T2 T3 T4 T1");
      await expect(me.team.moveSeed({ id: await idOf("T1"), seed: 6 })).rejects.toMatchObject({ code: "BAD_REQUEST", message: "Enter a seed from 1 to 5" });
      await expect(me.team.moveSeed({ id: await idOf("T6"), seed: 1 })).rejects.toMatchObject({ code: "CONFLICT" });
    });

    it("keep every seed when two moves land together", async () => {
      await addTeams(6);
      await Promise.all([me.team.moveSeed({ id: await idOf("T6"), seed: 1 }), me.team.moveSeed({ id: await idOf("T1"), seed: 4 })]);
      expect((await teams()).map((t) => t.seed)).toEqual([1, 2, 3, 4, 5, 6]);
    });

    it("are locked once a stage has its matches", async () => {
      await addTeams(8);
      const { stages } = await me.event.saveFormat({ eventId, stages: [pools, gold] });
      await fill(stages[0]!.id);
      const id = await idOf("T3");
      for (const action of [() => me.team.moveSeed({ id, seed: 1 }), () => me.team.delete({ id }), () => me.team.remove({ eventId, teamIds: [id] })]) {
        await expect(action()).rejects.toMatchObject({ code: "CONFLICT" });
      }
      expect(await prisma.match.count({ where: { stageId: stages[0]!.id, OR: [{ team1Id: null }, { team2Id: null }] } })).toBe(0);
    });
  });

  describe("a tournament", () => {
    const managed = () => me.tournament.getManaged({ id: tournamentId });

    afterAll(async () => void (await prisma.location.deleteMany({ where: { ownerId: { in: users } } })));

    it("starts with its dates, and its venue's courts", async () => {
      const venue = await me.location.create({ name: "Ocean Beach", address: "120 Shoreline Dr", notes: "Parking is free before 9." });
      for (const n of [1, 2]) await me.court.createForLocation({ locationId: venue.id, name: `Court ${n}` });
      const { id } = await me.tournament.create({ name: "  Fall Classic ", startDate: "2027-10-01", endDate: "2027-10-03", locationId: venue.id });
      expect(await me.tournament.getManaged({ id })).toMatchObject({
        name: "Fall Classic", startDate: "2027-10-01", endDate: "2027-10-03", venueLocked: false, events: [],
        venue: { name: "Ocean Beach", address: "120 Shoreline Dr", notes: "Parking is free before 9." },
        courts: [{ name: "Court 1" }, { name: "Court 2" }], spareCourts: [],
      });
      expect(await prisma.tournamentCourt.count({ where: { tournamentId: id } })).toBe(2);
      await expect(other.tournament.create({ name: "Theirs", locationId: venue.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("saves only the fields that are sent", async () => {
      await me.tournament.update({ id: tournamentId, startDate: "2027-06-18", endDate: "2027-06-20", description: "  Bring water. " });
      await me.tournament.update({ id: tournamentId, name: "Summer Sand Open" });
      expect(await managed()).toMatchObject({ name: "Summer Sand Open", startDate: "2027-06-18", endDate: "2027-06-20", description: "Bring water." });
      await me.tournament.update({ id: tournamentId, description: " " });
      expect((await managed()).description).toBeNull();
    });

    it("checks a date against the one already saved", async () => {
      await me.tournament.update({ id: tournamentId, startDate: "2027-06-18", endDate: "2027-06-20" });
      const refuse = (input: { startDate?: string | null; endDate?: string | null }) =>
        expect(me.tournament.update({ id: tournamentId, ...input })).rejects.toMatchObject({ code: "BAD_REQUEST" });
      await refuse({ endDate: "2027-06-17" });
      await refuse({ startDate: "2027-06-21" });
      await refuse({ endDate: "2027-07-19" });
      await refuse({ startDate: null });
      await refuse({ endDate: "2027-02-30" });
      expect(await managed()).toMatchObject({ startDate: "2027-06-18", endDate: "2027-06-20" });
    });

    it("sums up its events, and locks the venue once matches start", async () => {
      await addTeams(4, 1);
      const { stages } = await me.event.saveFormat({ eventId, stages: [{ key: "a", name: "Bracket", type: "SINGLE_ELIM" }] });
      const stageId = stages[0]!.id;
      expect((await managed()).events).toMatchObject([{ name: "Quads", teams: 4, stages: [{ type: "SINGLE_ELIM", matches: 0, done: 0 }], winner: null }]);
      await fill(stageId);
      expect((await managed()).venueLocked).toBe(false);
      for (let round = 0; round < 2; round++) {
        const open = (await me.match.getByStage({ stageId })).filter((m) => m.status === "SCHEDULED" && m.team1Id && m.team2Id);
        for (const m of open) await me.match.complete({ id: m.id, winnerId: m.team1Id! });
      }
      expect(await managed()).toMatchObject({ status: "IN_PROGRESS", venueLocked: true, events: [{ stages: [{ matches: 3, done: 3 }], winner: "T1" }] });
    });

    it("shows visitors what is on, what is next, and the results", async () => {
      await addTeams(4, 1);
      const { stages } = await me.event.saveFormat({ eventId, stages: [{ key: "a", name: "Bracket", type: "SINGLE_ELIM" }] });
      const stageId = stages[0]!.id;
      const home = () => as(null).tournament.getById({ id: tournamentId });
      expect((await home()).events).toEqual([]);
      await me.event.setPublished({ id: eventId, published: true });
      expect(await home()).toMatchObject({ live: [], next: [], events: [{ state: "published", teams: 4, waiting: 1 }] });
      await fill(stageId);
      const semi = (await me.match.getByStage({ stageId })).find((m) => m.bracketKey === "r1-m1");
      await me.match.recordGame({ matchId: semi!.id, gameNumber: 1, team1Score: 12, team2Score: 9 });
      const live = await home();
      const list = () => as(null).tournament.getMatches({ id: tournamentId });
      expect(await list()).toMatchObject({ over: false, events: [{ id: eventId }] });
      expect((await list()).matches.map((m) => [m.title, m.card.status])).toEqual([["Quads · Semifinal", "live"], ["Quads · Semifinal", "upcoming"], ["Quads · Final", "upcoming"]]);
      expect(live).toMatchObject({ state: "live", events: [{ state: "live", now: "Bracket · Semifinal" }] });
      expect(live.live.map((m) => [m.id, m.title, m.card.team1.setScores])).toEqual([[semi!.id, "Quads · Semifinal", [12]]]);
      expect(live.next.map((m) => [m.teams, m.round])).toEqual([[expect.stringMatching(/^T\d vs T\d$/), "Semifinal"], ["Winner of W1 vs Winner of W2", "Final"]]);
      for (let round = 0; round < 2; round++) {
        const open = (await me.match.getByStage({ stageId })).filter((m) => m.status !== "COMPLETED" && m.team1Id && m.team2Id);
        for (const m of open) await me.match.complete({ id: m.id, winnerId: m.team1Id! });
      }
      const over = await home();
      expect(over).toMatchObject({ state: "completed", live: [], next: [] });
      expect(over.events[0]!.places.map((p) => p.place)).toEqual([1, 2, 3, 3]);
      expect(JSON.stringify(over)).not.toContain("@test.io");
      const results = await list();
      expect(results.over).toBe(true);
      expect(results.matches.map((m) => [m.title, m.card.status])).toEqual([["Quads · Final", "completed"], ["Quads · Semifinal", "completed"], ["Quads · Semifinal", "completed"]]);
      expect(JSON.stringify(results)).not.toContain("@test.io");
      // A draft's matches are nobody else's business.
      await prisma.event.update({ where: { id: eventId }, data: { status: "DRAFT" } });
      expect(await list()).toMatchObject({ events: [], matches: [] });
    });

    it("shows visitors an event with every stage, and a draft to its organizer alone", async () => {
      await addTeams(4, 1);
      const { stages } = await me.event.saveFormat({ eventId, stages: [
        { key: "p", name: "Pools", type: "ROUND_ROBIN", poolSize: 4, matchFormat: { sets: 1, pointsToWin: 21 }, next: [{ place: 1, to: "g" }, { place: 2, to: "g" }] },
        { key: "g", name: "Final", type: "SINGLE_ELIM", day: 2 },
      ] });
      const id = (key: string) => stages.find((s) => s.key === key)!.id;
      const page = (who = as(null)) => who.event.getPage({ id: eventId });
      await expect(page()).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(page(other)).rejects.toMatchObject({ code: "NOT_FOUND" });
      expect(await page(me)).toMatchObject({ status: "DRAFT", tournament: { events: [{ id: eventId, pages: [] }] } });
      await me.event.setPublished({ id: eventId, published: true });
      const before = await page();
      expect(before).toMatchObject({ state: "published", entryCap: 8, tournament: { events: [{ id: eventId, pages: [] }] } });
      expect(before.teams.map((t) => [t.name, t.waiting])).toEqual([["T1", false], ["T2", false], ["T3", false], ["T4", false], ["T5", true]]);
      expect(before.stages.map((s) => [s.name, s.format.next.map((l) => l.to), s.data.matches.length])).toEqual([["Pools", [id("g"), id("g")], 0], ["Final", [], 0]]);
      await fill(id("p"));
      const during = await page();
      expect(during).toMatchObject({ state: "live", tournament: { events: [{ id: eventId, pages: [{ id: id("p"), name: "Pools" }] }] } });
      expect(during.stages[0]!.data).toMatchObject({ pools: [{ name: "Pool A" }] });
      expect(during.stages[0]!.data.matches).toHaveLength(6);
      // Its place in the navigation is the same from the tournament's pages.
      expect((await as(null).tournament.getById({ id: tournamentId })).events[0]!.pages).toEqual([{ id: id("p"), name: "Pools" }]);
      expect((await as(null).tournament.getMatches({ id: tournamentId })).events[0]!.pages).toEqual([{ id: id("p"), name: "Pools" }]);
      expect(JSON.stringify(during)).not.toMatch(/@test\.io|inviteCode/);
    });

    it("shows visitors its teams, naming the players of pairs alone", async () => {
      await addTeams(2, 1);
      const userId = users[0]!;
      await prisma.teamMember.create({ data: { teamId: await idOf("T1"), eventId, userId, role: "CAPTAIN" } });
      const list = async () => (await as(null).tournament.getTeams({ id: tournamentId })).events;
      expect(await list()).toEqual([]);
      await me.event.setPublished({ id: eventId, published: true });
      await prisma.event.update({ where: { id: eventId }, data: { teamSize: 4 } });
      expect((await list())[0]).toMatchObject({ id: eventId, pages: [], teams: [{ name: "T1", players: 1, names: [], waiting: false }, { name: "T2", players: 0 }, { name: "T3", waiting: true }] });
      await prisma.event.update({ where: { id: eventId }, data: { teamSize: 2 } });
      expect((await list())[0]!.teams[0]).toMatchObject({ names: ["Opal Test"] });
      expect(JSON.stringify(await list())).not.toMatch(/@test\.io|inviteCode/);
    });

    describe("and its courts", () => {
      let venueId: string;
      const names = (courts: { name: string }[]) => courts.map((c) => c.name).join(", ");
      const plan = async () => {
        const t = await managed();
        return { courtIds: t.courts.map((c) => c.id), events: t.events.map((e) => ({ eventId: e.id, courtIds: [...e.courtIds].sort() })) };
      };
      beforeEach(async () => {
        venueId = (await me.location.create({ name: "Ocean Beach" })).id;
        await me.tournament.setLocation({ id: tournamentId, locationId: venueId });
        await me.tournament.addCourts({ id: tournamentId, count: 3, name: "Court", surface: "sand" });
      });

      it("adds them numbered on, for every event that isn't finished", async () => {
        await me.event.create({ tournamentId, name: "Doubles", teamSize: 2 });
        const { courts, events } = await managed();
        expect(courts).toMatchObject([{ name: "Court 1", surface: "sand" }, { name: "Court 2" }, { name: "Court 3" }]);
        // The first event was there when they were added, and the second came after.
        expect(events.map((e) => e.courtIds.length)).toEqual([3, 3]);
        await me.tournament.addCourts({ id: tournamentId, count: 8, name: "Court", forEvents: false });
        const more = await managed();
        expect(names(more.courts.slice(-2))).toBe("Court 10, Court 11");
        expect(more.events.map((e) => e.courtIds.length)).toEqual([3, 3]);
        await Promise.all([1, 2].map(() => me.tournament.addCourts({ id: tournamentId, count: 1, name: "Net", forEvents: false })));
        expect(names((await managed()).courts.slice(-2))).toBe("Net 1, Net 2");
      });

      it("gives every event all of a new venue's courts", async () => {
        const gym = await me.location.create({ name: "Eastside" });
        for (const n of [1, 2]) await me.court.createForLocation({ locationId: gym.id, name: `Gym ${n}` });
        await me.tournament.setLocation({ id: tournamentId, locationId: gym.id });
        const { courts, events } = await managed();
        expect(names(courts)).toBe("Gym 1, Gym 2");
        expect(events[0]!.courtIds).toHaveLength(2);
      });

      it("saves the tournament's and each event's together, so a plan can be put back whole", async () => {
        const before = await plan();
        const [one, two, three] = before.courtIds as [string, string, string];
        await me.tournament.setStreams({ id: tournamentId, streams: [{ name: "Court 1", url: "https://example.com/1", courtId: one }] });
        const { stages } = await me.event.saveFormat({ eventId, stages: [pools, gold], courts: [{ key: "a", courtIds: [one, two] }] });
        const { streams, events } = await managed();
        const { stageCourts } = events[0]!;
        expect(stageCourts).toEqual([{ stageId: stages[0]!.id, courtIds: expect.arrayContaining([one, two]) }]);
        await me.tournament.setCourts({ id: tournamentId, courtIds: [two, three], events: [{ eventId, courtIds: [three] }] });
        const after = await managed();
        expect([names(after.courts), names(after.spareCourts), after.events[0]!.courtIds, after.streams[0]!.courtId]).toEqual(["Court 2, Court 3", "Court 1", [three], null]);
        // As Undo does.
        await me.tournament.setCourts({ id: tournamentId, ...before, events: before.events.map((e) => (e.eventId === eventId ? { ...e, stageCourts } : e)) });
        expect((await managed()).events[0]!.stageCourts[0]!.courtIds.sort()).toEqual([one, two].sort());
        await me.tournament.setStreams({ id: tournamentId, streams });
        expect(await plan()).toEqual(before);
        expect((await managed()).streams).toEqual(streams);
      });

      it("refuses courts and events that aren't the tournament's", async () => {
        const { courtIds } = await plan();
        const save = (input: object) => expect(me.tournament.setCourts({ id: tournamentId, courtIds, ...input })).rejects.toMatchObject({ code: "BAD_REQUEST" });
        const second = await me.tournament.create({ name: "Another" });
        const theirs = await me.event.create({ tournamentId: second.id, name: "Doubles", teamSize: 2 });
        await save({ events: [{ eventId: theirs.id, courtIds: [] }] });
        await save({ courtIds: courtIds.slice(1), events: [{ eventId, courtIds: [courtIds[0]!] }] });
        await expect(me.tournament.addCourts({ id: second.id, count: 1, name: "Court" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
        await expect(other.tournament.addCourts({ id: tournamentId, count: 1, name: "Court" })).rejects.toMatchObject({ code: "NOT_FOUND" });
      });

      it("keeps an event on a court that has one of its matches", async () => {
        const { courtIds } = await plan();
        const stage = await prisma.stage.create({ data: { eventId, order: 1, name: "Bracket", type: "SINGLE_ELIM" } });
        await prisma.match.create({ data: { stageId: stage.id, courtId: courtIds[0]! } });
        await expect(me.tournament.setCourts({ id: tournamentId, courtIds, events: [{ eventId, courtIds: courtIds.slice(1) }] })).rejects.toMatchObject({ code: "CONFLICT" });
        await me.tournament.setCourts({ id: tournamentId, courtIds, events: [{ eventId, courtIds: courtIds.slice(0, 1) }] });
      });
    });

    it("is only for its organizer", async () => {
      for (const [caller, code] of [[other, "NOT_FOUND"], [as(null), "UNAUTHORIZED"]] as const) {
        await expect(caller.tournament.getManaged({ id: tournamentId })).rejects.toMatchObject({ code });
        await expect(caller.tournament.update({ id: tournamentId, name: "Mine now" })).rejects.toMatchObject({ code });
      }
    });
  });

  describe("an event", () => {
    const managed = () => me.event.getManaged({ id: eventId });

    it("starts with its stages, courts and sizes, or not at all", async () => {
      const make = (day: number) => me.event.create({ tournamentId, name: "Women’s Open", teamSize: 2, entryCap: 12, firstDay: 2, stages: [{ ...gold, day }] });
      const { id } = await make(1);
      expect(await me.event.getFormat({ eventId: id })).toMatchObject({ teamSize: 2, entryCap: 12, days: 1, stages: [{ name: "Gold", type: "DOUBLE_ELIM" }] });
      await expect(make(2)).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(await prisma.event.count({ where: { tournamentId } })).toBe(2);
    });

    it("reads as its pages need it", async () => {
      await me.tournament.update({ id: tournamentId, startDate: "2027-06-18", endDate: "2027-06-20" });
      await me.event.update({ id: eventId, description: "  Open to all.  ", payouts: [{ place: 2, item: "Medals" }, { place: 1, amount: 500 }] });
      expect(await managed()).toMatchObject({
        name: "Quads", description: "Open to all.", status: "DRAFT", teamSize: 4, entryCap: 8, firstDay: 1, days: 2, locked: false, stages: [],
        payouts: [{ place: 1, amount: 500 }, { place: 2, item: "Medals" }],
        tournament: { id: tournamentId, name: "Summer Sand Classic", startDate: "2027-06-18", endDate: "2027-06-20" },
      });
      await me.event.update({ id: eventId, description: null, payouts: [] });
      expect(await managed()).toMatchObject({ description: null, payouts: [] });
    });

    it("keeps its size once its matches are made, but not its name or prizes", async () => {
      await addTeams(8);
      const { stages } = await me.event.saveFormat({ eventId, stages: [pools, gold] });
      await fill(stages[0]!.id);
      expect(await managed()).toMatchObject({ locked: true, stages: [{ matches: 12, done: 0 }, { matches: 0, done: 0 }] });
      for (const change of [{ teamSize: 2 }, { entryCap: 16 }]) await expect(me.event.update({ id: eventId, ...change })).rejects.toMatchObject({ code: "CONFLICT" });
      await me.event.update({ id: eventId, name: "Coed Quads", payouts: [{ place: 1, amount: 100 }] });
      expect(await managed()).toMatchObject({ name: "Coed Quads", teamSize: 4 });
    });

    it("shows how far each stage has got", async () => {
      await addTeams(8);
      const { stages } = await me.event.saveFormat({ eventId, stages: [{ ...pools, matchFormat: null }, { ...gold, day: 1, matchFormat: null }] });
      const [first, second] = stages.map((s) => s.id) as [string, string];
      expect(await me.event.getProgress({ eventId })).toEqual({});
      await fill(first);
      const [match] = await me.match.getByStage({ stageId: first });
      await me.match.recordGame({ matchId: match!.id, gameNumber: 1, team1Score: 12, team2Score: 9 });
      expect((await me.tournament.getManaged({ id: tournamentId })).events.find((e) => e.id === eventId)!.now).toBe("Pool A");
      const started = (await me.event.getProgress({ eventId }))[first]!;
      expect(started).toMatchObject({ state: "live", matches: 12, played: 0, bracket: null, winner: null, current: { title: "Pool A", live: true, sets: [[12, 9]] } });
      expect(started.pools.map((p) => [p.name, p.teams.map((t) => t.name).join(" ")])).toEqual([["Pool A", "T1 T4 T5 T8"], ["Pool B", "T2 T3 T6 T7"]]);

      for (const m of await me.match.getByStage({ stageId: first })) await me.match.complete({ id: m.id, winnerId: m.team1Id! });
      await fill(second);
      const semi = (await me.match.getByStage({ stageId: second })).find((m) => m.bracketKey === "r1-m1")!;
      await me.match.recordGame({ matchId: semi.id, gameNumber: 1, team1Score: 25, team2Score: 20 });
      const progress = await me.event.getProgress({ eventId });
      expect(progress[first]).toMatchObject({ state: "finished", played: 12, current: null });
      expect(progress[second]).toMatchObject({
        state: "live", matches: 6, played: 1, winner: null, current: { title: "Winners semifinal", live: false },
        bracket: { teams: ["T1", "T2", "T4", "T3"], matches: { "r1-m1": { winner: semi.team1!.name, sets: [[25, 20]] } } },
      });
      await expect(other.event.getProgress({ eventId })).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("is only for its organizer", async () => {
      await expect(other.event.getManaged({ id: eventId })).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(as(null).event.getManaged({ id: eventId })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    });
  });

  it("are only for the event's organizer", async () => {
    await addTeams(2);
    const id = await idOf("T1");
    const calls: ((c: Caller) => Promise<unknown>)[] = [
      (c) => c.event.getFormat({ eventId }),
      (c) => c.event.saveFormat({ eventId, stages: [] }),
      (c) => c.team.remove({ eventId, teamIds: [id] }),
      (c) => c.team.delete({ id }),
      (c) => c.team.moveSeed({ id, seed: 2 }),
    ];
    for (const call of calls) {
      await expect(call(other)).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(call(as(null))).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }
    expect(await order()).toBe("T1 T2");
  });
});
