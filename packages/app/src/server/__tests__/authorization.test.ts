import { describe, expect, it, vi } from "vitest";

// The real client opens a connection pool on import; the tests inject a fake instead.
vi.mock("../../lib/prisma", () => ({ prisma: {} }));

import { appRouter } from "../root";
import { createCallerFactory, type Context } from "../trpc";
import { ownedFindFirst } from "./helpers";

const OWNER = "user-owner";
const STRANGER = "user-stranger";

// Row id -> owner of the tournament it belongs to.
const ownerOf: Record<string, string> = {
  t1: OWNER,
  e1: OWNER,
  s1: OWNER,
  tm1: OWNER,
  tm2: OWNER,
  m1: OWNER,
  m2: OWNER,
};

const matches: Record<string, { team1Id: string | null; team2Id: string | null }> = {
  m1: { team1Id: "tm1", team2Id: "tm2" },
  m2: { team1Id: "tm1", team2Id: null },
};

const findFirst = (extra?: (id: string) => object) => ownedFindFirst(ownerOf, extra);

function setup(userId: string | null) {
  const prisma = {
    tournament: { findFirst: findFirst(), update: vi.fn(async () => ({})), delete: vi.fn(async () => ({})), findMany: vi.fn(async () => []) },
    event: { findFirst: findFirst() },
    stage: { findFirst: findFirst() },
    team: {
      findFirst: findFirst(),
      update: vi.fn(async () => ({})),
      count: vi.fn(async () => 2),
    },
    match: {
      findFirst: findFirst((id) => matches[id] ?? { team1Id: null, team2Id: null }),
      create: vi.fn(async () => ({})),
      update: vi.fn(async () => ({})),
    },
    teamMember: { findMany: vi.fn(async () => []) },
    pool: { count: vi.fn(async () => 1) },
    // By default every requested team is in the pool.
    stageLink: { findFirst: vi.fn(async () => null) },
    poolTeam: { count: vi.fn(async ({ where }: { where: { teamId: { in: string[] } } }) => where.teamId.in.length) },
    eventCourt: { count: vi.fn(async () => 1) },
    // What a transaction does is tested against a real database; this only shows it began.
    $transaction: vi.fn(async (_run: unknown) => ({})),
  };
  const caller = createCallerFactory(appRouter)({ prisma, userId } as unknown as Context);
  return { prisma, caller };
}

type Caller = ReturnType<typeof setup>["caller"];
type Prisma = ReturnType<typeof setup>["prisma"];

// Every mutation that touches an existing record, with the write it must guard.
const guarded: { name: string; call: (c: Caller) => Promise<unknown>; write: (p: Prisma) => unknown }[] = [
  { name: "tournament.updateStatus", call: (c) => c.tournament.updateStatus({ id: "t1", status: "COMPLETED" }), write: (p) => p.tournament.update },
  { name: "tournament.delete", call: (c) => c.tournament.delete({ id: "t1" }), write: (p) => p.tournament.delete },
  { name: "tournament.setImage", call: (c) => c.tournament.setImage({ id: "t1", imagePath: null }), write: (p) => p.tournament.update },
  { name: "team.create", call: (c) => c.team.create({ eventId: "e1", name: "Spikers" }), write: (p) => p.$transaction },
  { name: "team.update", call: (c) => c.team.update({ id: "tm1", name: "Setters" }), write: (p) => p.team.update },
  { name: "team.delete", call: (c) => c.team.delete({ id: "tm1" }), write: (p) => p.$transaction },
  { name: "team.remove", call: (c) => c.team.remove({ eventId: "e1", teamIds: ["tm1"] }), write: (p) => p.$transaction },
  { name: "team.moveSeed", call: (c) => c.team.moveSeed({ id: "tm1", seed: 2 }), write: (p) => p.$transaction },
  { name: "event.saveFormat", call: (c) => c.event.saveFormat({ eventId: "e1", stages: [] }), write: (p) => p.$transaction },
  { name: "match.create", call: (c) => c.match.create({ stageId: "s1", team1Id: "tm1", team2Id: "tm2" }), write: (p) => p.match.create },
  { name: "match.move", call: (c) => c.match.move({ matchId: "m1", courtId: "c1", minute: 540, moveLater: true, timeZone: "America/Chicago" }), write: (p) => p.$transaction },
  { name: "match.putBack", call: (c) => c.match.putBack({ tournamentId: "t1", slots: [] }), write: (p) => p.$transaction },
  { name: "stage.saveDetails", call: (c) => c.stage.saveDetails({ stageId: "s1", name: "Pools", courtIds: [] }), write: (p) => p.$transaction },
  { name: "match.updateStatus", call: (c) => c.match.updateStatus({ id: "m1", status: "IN_PROGRESS" }), write: (p) => p.match.update },
];

describe.each(guarded)("$name", ({ call, write }) => {
  it("rejects signed-out callers", async () => {
    const { caller, prisma } = setup(null);
    await expect(call(caller)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(write(prisma)).not.toHaveBeenCalled();
  });

  it("rejects callers who don't own the tournament", async () => {
    const { caller, prisma } = setup(STRANGER);
    await expect(call(caller)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(write(prisma)).not.toHaveBeenCalled();
  });

  it("lets the owner through", async () => {
    const { caller, prisma } = setup(OWNER);
    await call(caller);
    expect(write(prisma)).toHaveBeenCalledOnce();
  });
});

describe("match.create", () => {
  it("rejects teams from another event", async () => {
    const { caller, prisma } = setup(OWNER);
    prisma.team.count.mockResolvedValue(1);
    await expect(caller.match.create({ stageId: "s1", team1Id: "tm1", team2Id: "tm-elsewhere" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(prisma.match.create).not.toHaveBeenCalled();
  });
});

describe("match.create pool and court validation", () => {
  it("does no pool or court lookups when neither is given", async () => {
    const { caller, prisma } = setup(OWNER);
    await caller.match.create({ stageId: "s1", team1Id: "tm1", team2Id: "tm2" });
    expect(prisma.pool.count).not.toHaveBeenCalled();
    expect(prisma.eventCourt.count).not.toHaveBeenCalled();
  });

  it("only accepts a pool from the same pool-play or round-robin stage", async () => {
    const { caller, prisma } = setup(OWNER);
    await caller.match.create({ stageId: "s1", poolId: "p1" });
    expect(prisma.pool.count).toHaveBeenCalledWith({
      where: { id: "p1", stageId: "s1", stage: { type: { in: ["POOL_PLAY", "ROUND_ROBIN"] } } },
    });
  });

  it("rejects a pool that fails that check", async () => {
    const { caller, prisma } = setup(OWNER);
    prisma.pool.count.mockResolvedValue(0);
    await expect(caller.match.create({ stageId: "s1", poolId: "p-elsewhere" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(prisma.match.create).not.toHaveBeenCalled();
  });

  it("rejects teams that aren't assigned to the pool", async () => {
    const { caller, prisma } = setup(OWNER);
    prisma.poolTeam.count.mockResolvedValue(1);
    await expect(caller.match.create({ stageId: "s1", poolId: "p1", team1Id: "tm1", team2Id: "tm2" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(prisma.match.create).not.toHaveBeenCalled();
  });

  it("creates a pool match between pool teams", async () => {
    const { caller, prisma } = setup(OWNER);
    await caller.match.create({ stageId: "s1", poolId: "p1", team1Id: "tm1", team2Id: "tm2" });
    expect(prisma.match.create).toHaveBeenCalledOnce();
  });

  it("only accepts a court allocated to the stage's event", async () => {
    const { caller, prisma } = setup(OWNER);
    await caller.match.create({ stageId: "s1", courtId: "c1" });
    expect(prisma.eventCourt.count).toHaveBeenCalledWith({
      where: { courtId: "c1", event: { stages: { some: { id: "s1" } } } },
    });
    expect(prisma.match.create).toHaveBeenCalledOnce();
  });

  it("rejects a court that isn't allocated to the event", async () => {
    const { caller, prisma } = setup(OWNER);
    prisma.eventCourt.count.mockResolvedValue(0);
    await expect(caller.match.create({ stageId: "s1", courtId: "c-elsewhere" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(prisma.match.create).not.toHaveBeenCalled();
  });
});

describe("a tournament's image", () => {
  it("can't be uploaded by anyone but its owner", async () => {
    vi.stubGlobal("fetch", vi.fn());
    for (const [user, code] of [[STRANGER, "NOT_FOUND"], [null, "UNAUTHORIZED"]] as const) {
      await expect(setup(user).caller.tournament.uploadImage({ id: "t1", jpeg: "/9j/" })).rejects.toMatchObject({ code });
    }
    expect(fetch).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("can't be another tournament's file", async () => {
    const { caller, prisma } = setup(OWNER);
    await expect(caller.tournament.setImage({ id: "t1", imagePath: "t2/0b4bb9a1-6a37-4d2a-9d0e-0a3a8a2f6f11.jpg" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(prisma.tournament.update).not.toHaveBeenCalled();
  });
});

describe("tournament listings", () => {
  it("getMine only asks for the caller's tournaments and teams", async () => {
    const { caller, prisma } = setup(OWNER);
    await caller.tournament.getMine();
    expect(prisma.tournament.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { ownerId: OWNER } }));
    await caller.tournament.getMyResults();
    expect(prisma.teamMember.findMany).toHaveBeenCalledTimes(2);
    for (const [query] of prisma.teamMember.findMany.mock.calls as unknown as [{ where: object }][]) expect(query.where).toMatchObject({ userId: OWNER });
  });

  it("getMine rejects signed-out callers", async () => {
    const { caller } = setup(null);
    await expect(caller.tournament.getMine()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("public listings select only the owner's id and name", async () => {
    const { caller, prisma } = setup(null);
    await caller.tournament.getAll();
    expect(prisma.tournament.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ include: expect.objectContaining({ owner: { select: { id: true, name: true } } }) })
    );
  });
});
