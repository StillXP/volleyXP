// Runs against a real Postgres, as integration.test.ts does: see there for how to set one up.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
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

describe.skipIf(!url)("someone's own page, against a real database", () => {
  const prisma = new PrismaClient({ adapter: new PrismaPg(new Pool({ connectionString: url })) });
  const as = (userId: string | null) => createCallerFactory(appRouter)({ prisma, userId } as unknown as Context);
  type Caller = ReturnType<typeof as>;
  const users: string[] = [];
  let owner: Caller;
  let player: Caller;

  beforeAll(async () => {
    for (const name of ["Olive", "Pat", "Theo"]) {
      users.push((await prisma.user.create({ data: { email: `${name}-dashboard-${Date.now()}@test.io`, name: `${name} Test`, firstName: name, lastName: "Test" } })).id);
    }
    owner = as(users[0]!);
    player = as(users[1]!);
  });
  afterEach(async () => {
    await prisma.tournament.deleteMany({ where: { ownerId: { in: users } } });
  });
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.$disconnect();
  });

  const pools = { key: "p", name: "Pools", type: "POOL_PLAY" as const, poolSize: 4, matchFormat: { sets: 1 as const, pointsToWin: 21 }, next: [{ place: 1, to: "g" }, { place: 2, to: "g" }, { place: 3, to: "s" }, { place: 4, to: "s" }] };
  const bracket = (key: string, name: string) => ({ key, name, type: "SINGLE_ELIM" as const, matchFormat: { sets: 1 as const, pointsToWin: 21 } });

  /** Eight teams, T1 the best, with Pat and Theo on one of them. */
  const make = async (seat: number) => {
    const tournament = await owner.tournament.create({ name: "Bay Bash", startDate: "2027-05-15", endDate: "2027-05-16" });
    const { id: eventId } = await owner.event.create({ tournamentId: tournament.id, name: "Men’s Open", teamSize: 2, entryCap: 8, firstDay: 2, stages: [pools, bracket("g", "Gold bracket"), bracket("s", "Silver bracket")] });
    for (let i = 1; i <= 8; i++) await owner.team.create({ eventId, name: `T${i}` });
    const { id: teamId } = await prisma.team.findFirstOrThrow({ where: { eventId, name: `T${seat}` } });
    await prisma.teamMember.createMany({ data: [users[1]!, users[2]!].map((userId, i) => ({ teamId, eventId, userId, role: i === 0 ? ("CAPTAIN" as const) : ("PLAYER" as const) })) });
    const { stages } = await owner.event.getFormat({ eventId });
    return { tournamentId: tournament.id, eventId, teamId, stage: (name: string) => stages.find((s) => s.name === name)!.key! };
  };
  const fill = async (stageId: string) => {
    const { teams } = await owner.stage.incoming({ stageId });
    await owner.stage.fill({ stageId, teamIds: teams.map((t) => t.teamId) });
  };
  /** Plays a stage out, the better team always winning. */
  const play = async (stageId: string) => {
    for (;;) {
      const { matches } = await owner.stage.getManaged({ stageId });
      const next = matches.find((m) => m.status !== "COMPLETED" && m.team1 && m.team2);
      if (!next) return;
      const first = next.team1!.name < next.team2!.name;
      await owner.match.setScore({ matchId: next.id, sets: [first ? { team1Score: 21, team2Score: 10 } : { team1Score: 10, team2Score: 21 }], from: [] });
    }
  };

  it("follows an event from sign-ups to results, for both sides", async () => {
    const { eventId, stage, teamId } = await make(5);
    await owner.event.setRegistration({ id: eventId, open: true });
    let mine = await owner.tournament.getMine();
    expect(mine.running[0]).toMatchObject({ name: "Bay Bash", state: "open", events: [{ id: eventId, state: "open", teams: 8, confirm: null }] });
    expect(mine.teams).toEqual([]);
    let [team] = (await player.tournament.getMine()).teams;
    expect(team).toMatchObject({ id: teamId, state: "registered", teammates: ["Theo Test"], startDate: "2027-05-16", endDate: "2027-05-16", match: null });

    await fill(stage("Pools"));
    [team] = (await player.tournament.getMine()).teams;
    expect(team).toMatchObject({ state: "live", match: { live: false, opponent: expect.stringMatching(/^T\d$/), round: expect.stringMatching(/^Pool [AB]$/) } });

    await play(stage("Pools"));
    mine = await owner.tournament.getMine();
    expect(mine.running[0]!.events[0]!.confirm).toEqual({ stageId: stage("Gold bracket"), from: ["Pools"], teams: 8, problem: false });
    expect(await player.tournament.getMyResults()).toEqual([]);

    await fill(stage("Gold bracket"));
    await fill(stage("Silver bracket"));
    expect((await owner.tournament.getMine()).running[0]!.events[0]!.confirm).toBeNull();
    await play(stage("Gold bracket"));
    await play(stage("Silver bracket"));

    // T5 is third in its pool, then wins Silver: right after the four Gold teams.
    expect(await player.tournament.getMyResults()).toEqual([
      { eventId, event: "Men’s Open", tournament: "Bay Bash", day: "2027-05-16", teammates: ["Theo Test"], place: 5, teams: 8, record: { wins: 3, losses: 2, draws: 0 } },
    ]);
    expect((await player.tournament.getMine()).teams).toEqual([]);
    mine = await owner.tournament.getMine();
    expect(mine.running).toEqual([]);
    expect(mine.past).toMatchObject([{ name: "Bay Bash", cancelled: false, events: 1, teams: 8 }]);
  });

  it("says where a team is in line, and leaves out withdrawn teams and drafts", async () => {
    const { eventId, teamId } = await make(5);
    expect((await player.tournament.getMine()).teams).toEqual([]);
    await owner.event.setRegistration({ id: eventId, open: true });
    await prisma.team.create({ data: { eventId, name: "Earlier", status: "WAITLISTED", createdAt: new Date(2020, 0, 1) } });
    await prisma.team.update({ where: { id: teamId }, data: { status: "WAITLISTED" } });
    expect((await player.tournament.getMine()).teams).toMatchObject([{ state: "waiting", line: 2 }]);
    await prisma.team.update({ where: { id: teamId }, data: { status: "WITHDRAWN" } });
    expect((await player.tournament.getMine()).teams).toEqual([]);
  });

  it("shows nobody else's, and never an email or an invite code", async () => {
    const { eventId } = await make(5);
    await owner.event.setRegistration({ id: eventId, open: true });
    const seen = await player.tournament.getMine();
    expect([seen.running, seen.past]).toEqual([[], []]);
    expect(JSON.stringify(seen)).not.toMatch(/@test\.io|inviteCode/);
    for (const call of [as(null).tournament.getMine(), as(null).tournament.getMyResults()]) await expect(call).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});
