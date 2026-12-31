// Runs against a real Postgres, as integration.test.ts does: see there for how to set one up.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";

vi.mock("../../lib/prisma", () => ({ prisma: {} }));

import { PrismaClient } from "../../generated/prisma/client";
import { appRouter } from "../root";
import { createCallerFactory, type Context } from "../trpc";

const url = process.env.TEST_DATABASE_URL;
if (url && !/_test(\?|$)/.test(url)) throw new Error("TEST_DATABASE_URL must point at a database whose name ends in _test");

const timeZone = "America/Chicago";
const nine = { start: 540, minutes: 60 };

describe.skipIf(!url)("match schedules, against a real database", () => {
  const pool = new Pool({ connectionString: url });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  const as = (userId: string | null) => createCallerFactory(appRouter)({ prisma, userId } as unknown as Context);
  const users: string[] = [];
  let me: ReturnType<typeof as>;
  let other: ReturnType<typeof as>;
  let id: string;
  let venueId: string;
  let courts: string[];

  beforeAll(async () => {
    for (const name of ["Sky", "Sam"]) users.push((await prisma.user.create({ data: { email: `${name}-schedule-${Date.now()}@test.io`, name: `${name} Test`, firstName: name, lastName: "Test" } })).id);
    [me, other] = [as(users[0]!), as(users[1]!)];
  });
  beforeEach(async () => {
    venueId = (await me.location.create({ name: "Ocean Beach" })).id;
    courts = [];
    for (const n of [1, 2]) courts.push((await me.court.createForLocation({ locationId: venueId, name: `Court ${n}` })).id);
    id = (await me.tournament.create({ name: "Summer", startDate: "2027-06-18", endDate: "2027-06-20", locationId: venueId })).id;
  });
  afterAll(async () => {
    await prisma.tournament.deleteMany({ where: { ownerId: { in: users } } });
    await prisma.location.deleteMany({ where: { ownerId: { in: users } } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.$disconnect();
  });

  /** An event with one stage and its teams, not yet confirmed. */
  const event = async (type: "SINGLE_ELIM" | "ROUND_ROBIN", teams = 4, name = "Quads") => {
    const eventId = (await me.event.create({ tournamentId: id, name, teamSize: 4 })).id;
    const stage = await prisma.stage.create({ data: { eventId, order: 1, name: "Main", type, poolSize: type === "ROUND_ROBIN" ? 4 : null } });
    await prisma.team.createMany({ data: Array.from({ length: teams }, (_, i) => ({ eventId, name: `${name} ${i + 1}`, seed: i + 1 })) });
    return { eventId, stageId: stage.id };
  };
  const fill = async (stageId: string) => me.stage.fill({ stageId, teamIds: (await me.stage.incoming({ stageId })).teams.map((t) => t.teamId) });
  const save = (stageId: string, schedule: typeof nine | null, courtIds = courts) => me.stage.saveDetails({ stageId, name: "Main", courtIds, schedule, timeZone });
  const matches = async (stageId: string) => (await me.stage.getManaged({ stageId })).matches;
  /** "Court 1 at 540" for each match, in the order they are played. */
  const slots = async (stageId: string) => (await matches(stageId)).map((m) => (m.court ? `${m.court.name} at ${m.startMinute}` : null));
  const move = (matchId: string, courtId: string, minute: number, moveLater = false) => ({ matchId, courtId, minute, moveLater, timeZone });

  it("gives a stage's matches their courts and times once its teams are confirmed", async () => {
    const { stageId, eventId } = await event("SINGLE_ELIM");
    expect(await me.stage.previewSchedule({ stageId, courtIds: courts, schedule: nine, timeZone })).toBeNull();
    await save(stageId, nine);
    expect((await prisma.location.findUniqueOrThrow({ where: { id: venueId } })).timeZone).toBe(timeZone);
    expect((await me.event.getFormat({ eventId })).schedules).toEqual([{ key: stageId, ...nine }]);
    await fill(stageId);
    // The final waits for both semifinals.
    expect(await slots(stageId)).toEqual(["Court 1 at 540", "Court 2 at 540", "Court 1 at 600"]);
    expect(new Date((await matches(stageId))[0]!.scheduledTime!).toISOString()).toBe("2027-06-18T14:00:00.000Z");
  });

  it("schedules again when the times or courts change, but not for a new name, and Undo puts it back", async () => {
    const { stageId } = await event("SINGLE_ELIM");
    await fill(stageId);
    const { before: none } = await save(stageId, nine);
    const [semi] = await matches(stageId);
    await me.match.move(move(semi!.id, courts[1]!, 480));
    expect(await slots(stageId)).toEqual(["Court 2 at 480", "Court 2 at 540", "Court 1 at 600"]);
    await me.stage.saveDetails({ stageId, name: "Finals", courtIds: courts });
    expect(await slots(stageId)).toEqual(["Court 2 at 480", "Court 2 at 540", "Court 1 at 600"]);

    // The one that was moved stays.
    const { before } = await save(stageId, { start: 600, minutes: 30 }, [courts[0]!]);
    expect(await slots(stageId)).toEqual(["Court 2 at 480", "Court 1 at 600", "Court 1 at 630"]);
    await me.stage.saveDetails({ stageId, name: "Main", courtIds: courts, schedule: nine, slots: before });
    expect(await slots(stageId)).toEqual(["Court 2 at 480", "Court 2 at 540", "Court 1 at 600"]);
    await me.stage.saveDetails({ stageId, name: "Main", courtIds: courts, schedule: null, slots: none });
    expect(await slots(stageId)).toEqual([null, null, null]);
  });

  it("skips times another event has the courts, and says what it comes to", async () => {
    const first = await event("SINGLE_ELIM", 4, "Open");
    await fill(first.stageId);
    await save(first.stageId, nine);
    const second = await event("ROUND_ROBIN");
    await fill(second.stageId);
    const preview = await me.stage.previewSchedule({ stageId: second.stageId, courtIds: courts, schedule: nine, timeZone });
    await save(second.stageId, nine);
    // Court 1 is free from 11:00, but the pool stays on Court 2 while that is no later.
    expect((await slots(second.stageId)).sort()).toEqual(["Court 1 at 720", "Court 1 at 780", "Court 2 at 600", "Court 2 at 660", "Court 2 at 720", "Court 2 at 780"]);
    expect(preview).toMatchObject({ matches: 6, courts: 2, from: { minute: 600, later: 0 }, to: { minute: 840, later: 0 }, moved: 0, shared: true });
  });

  it("leaves matches that have started, and puts none before them", async () => {
    const { stageId } = await event("ROUND_ROBIN");
    await fill(stageId);
    await save(stageId, nine, [courts[0]!]);
    const list = await matches(stageId);
    for (const m of list.slice(0, 2)) await me.match.setScore({ matchId: m.id, sets: [{ team1Score: 5, team2Score: 3 }], from: [] });
    await save(stageId, { start: 540, minutes: 30 }, [courts[0]!]);
    const after = await slots(stageId);
    expect(after.slice(0, 2)).toEqual(["Court 1 at 540", "Court 1 at 600"]);
    expect(after.slice(2)).toEqual(["Court 1 at 630", "Court 1 at 660", "Court 1 at 690", "Court 1 at 720"]);
    await expect(me.match.move(move(list[0]!.id, courts[1]!, 600))).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("moves later matches on the court along, in every event there, and warns about clashes", async () => {
    const { stageId } = await event("ROUND_ROBIN");
    await fill(stageId);
    await save(stageId, nine, [courts[0]!]);
    const list = await matches(stageId);
    const after = await event("SINGLE_ELIM", 2, "Open");
    await fill(after.stageId);
    await save(after.stageId, { start: 900, minutes: 60 }, [courts[0]!]);

    expect((await me.match.checkMove(move(list[1]!.id, courts[0]!, 615)))[0]).toMatch(/^Court 1 also has Quads \d vs Quads \d at 11:00 AM\.$/);
    expect(await me.match.checkMove(move(list[1]!.id, courts[0]!, 615, true))).toEqual([]);
    const { before } = await me.match.move(move(list[1]!.id, courts[0]!, 615, true));
    expect(await slots(stageId)).toEqual([540, 615, 675, 735, 795, 855].map((m) => `Court 1 at ${m}`));
    expect(await slots(after.stageId)).toEqual(["Court 1 at 915"]);
    await me.match.putBack({ tournamentId: id, slots: before });
    expect(await slots(stageId)).toEqual([540, 600, 660, 720, 780, 840].map((m) => `Court 1 at ${m}`));
    expect(await slots(after.stageId)).toEqual(["Court 1 at 900"]);
  });

  it("warns when a bracket match would start before its teams are known", async () => {
    const { stageId } = await event("SINGLE_ELIM");
    await fill(stageId);
    await save(stageId, nine);
    const [semi, , final] = await matches(stageId);
    expect(await me.match.checkMove(move(final!.id, courts[0]!, 480))).toEqual(["Its teams come from a match that ends at 10:00 AM."]);
    expect(await me.match.checkMove(move(semi!.id, courts[0]!, 570))).toEqual([expect.stringMatching(/^Court 1 also has another match/), "It ends after its teams’ next match starts, at 10:00 AM."]);
  });

  it("keeps the time by the clock when the dates or the time zone change", async () => {
    const { stageId } = await event("SINGLE_ELIM");
    await fill(stageId);
    await save(stageId, nine);
    const time = async () => new Date((await matches(stageId))[0]!.scheduledTime!).toISOString();
    await me.tournament.update({ id, startDate: "2027-12-10", endDate: "2027-12-12" });
    expect(await time()).toBe("2027-12-10T15:00:00.000Z");
    await me.location.update({ id: venueId, timeZone: "America/Denver" });
    expect(await time()).toBe("2027-12-10T16:00:00.000Z");
    expect((await slots(stageId))[0]).toBe("Court 1 at 540");
  });

  it("says what is missing, and takes only the event's own courts", async () => {
    const { stageId, eventId } = await event("SINGLE_ELIM");
    await fill(stageId);
    const [match] = await matches(stageId);
    await expect(me.match.move(move(match!.id, "nope", 540))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const slot = { matchId: match!.id, courtId: "nope", time: "2027-06-18T14:00:00.000Z", movedByHand: true };
    await me.match.putBack({ tournamentId: id, slots: [slot] });
    expect((await matches(stageId))[0]!.court).toBeNull();
    await expect(me.stage.saveDetails({ stageId, name: "Main", courtIds: courts, schedule: nine, timeZone: "Nowhere/Else" })).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await prisma.tournament.update({ where: { id }, data: { startDate: null, endDate: null } });
    expect((await me.event.getManaged({ id: eventId })).scheduleProblem).toMatch(/dates/);
    await expect(save(stageId, nine)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("is only for the organizer, and another's matches can't be put anywhere", async () => {
    const { stageId } = await event("SINGLE_ELIM");
    await fill(stageId);
    await save(stageId, nine);
    const [match] = await matches(stageId);
    for (const caller of [other, as(null)]) {
      await expect(caller.stage.previewSchedule({ stageId, courtIds: courts, schedule: nine, timeZone })).rejects.toThrow();
      await expect(caller.match.checkMove(move(match!.id, courts[0]!, 600))).rejects.toThrow();
      await expect(caller.match.move(move(match!.id, courts[0]!, 600))).rejects.toThrow();
    }
    const theirs = (await other.tournament.create({ name: "Theirs" })).id;
    await other.match.putBack({ tournamentId: theirs, slots: [{ matchId: match!.id, courtId: null, time: null, movedByHand: false }] });
    expect((await slots(stageId))[0]).toBe("Court 1 at 540");
  });

  it("shows the public the time at the venue", async () => {
    const { stageId, eventId } = await event("SINGLE_ELIM");
    await me.event.setPublished({ id: eventId, published: true });
    await save(stageId, nine);
    await fill(stageId);
    const page = await as(null).tournament.getMatches({ id });
    expect(page.timeZone).toBe(timeZone);
    expect(page.matches[0]!.card).toMatchObject({ location: "Court 1", startTime: "9:00 AM" });
  });
});
