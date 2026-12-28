import { describe, expect, it, vi } from "vitest";

// The real client opens a connection pool on import; the tests inject a fake instead.
vi.mock("../../lib/prisma", () => ({ prisma: {} }));

import { appRouter } from "../root";
import { createCallerFactory, type Context } from "../trpc";

function setup() {
  const prisma = {
    tournament: { findUniqueOrThrow: vi.fn(async (_args: unknown) => ({ id: "t1", status: "DRAFT", startDate: null, endDate: null, events: [] as unknown[] })) },
    match: { groupBy: vi.fn(async () => []) },
    team: { groupBy: vi.fn(async () => [{ eventId: "e1", status: "REGISTERED", _count: { _all: 3 } }, { eventId: "e1", status: "WITHDRAWN", _count: { _all: 1 } }, { eventId: "e1", status: "WAITLISTED", _count: { _all: 2 } }]) },
  };
  const caller = createCallerFactory(appRouter)({ prisma, userId: null } as unknown as Context);
  return { prisma, caller };
}

type Select = Record<string, unknown>;
const selected = (prisma: ReturnType<typeof setup>["prisma"]) =>
  (prisma.tournament.findUniqueOrThrow.mock.calls[0]![0] as { where: unknown; select: Select }).select;

describe("tournament.getById", () => {
  it("is readable without signing in, and looks the tournament up by id", async () => {
    const { caller, prisma } = setup();
    await caller.tournament.getById({ id: "t1" });
    expect(prisma.tournament.findUniqueOrThrow).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "t1" } }));
  });

  it("selects only the owner's id and name, never an email", async () => {
    const { caller, prisma } = setup();
    await caller.tournament.getById({ id: "t1" });
    expect(selected(prisma).owner).toEqual({ select: { id: true, name: true } });
  });

  it("selects events oldest first, with team counts rather than the teams", async () => {
    const { caller, prisma } = setup();
    await caller.tournament.getById({ id: "t1" });
    const events = selected(prisma).events as { orderBy: unknown; select: Select };
    expect(events.orderBy).toEqual({ createdAt: "asc" });
    expect(events.select).not.toHaveProperty("teams");
  });

  it("returns each event's prizes, and an empty list for an event without any", async () => {
    const { caller, prisma } = setup();
    const payouts = [{ place: 1, amount: 500, label: "1st Place" }];
    prisma.tournament.findUniqueOrThrow.mockResolvedValue({ id: "t1", status: "DRAFT", startDate: null, endDate: null, events: [{ id: "e1", status: "DRAFT", stages: [], payouts }, { id: "e2", status: "DRAFT", stages: [], payouts: null }] });
    const { events } = await caller.tournament.getById({ id: "t1" });
    expect(events.map((e) => e.payouts)).toEqual([payouts, []]);
    expect(events.map((e) => [e.teams, e.waiting])).toEqual([[3, 2], [0, 0]]);
    expect((selected(prisma).events as { select: Select }).select.payouts).toBe(true);
  });

  it("uses select rather than include, so only the listed fields can be returned", async () => {
    const { caller, prisma } = setup();
    await caller.tournament.getById({ id: "t1" });
    const args = prisma.tournament.findUniqueOrThrow.mock.calls[0]![0] as Record<string, unknown>;
    expect(args).toHaveProperty("select");
    expect(args).not.toHaveProperty("include");
  });
});

describe("tournament.listPublic", () => {
  const listing = () => {
    const prisma = { tournament: { findMany: vi.fn(async (_args: unknown) => []) }, match: { groupBy: vi.fn(async () => []) }, team: { groupBy: vi.fn(async () => []) } };
    const caller = createCallerFactory(appRouter)({ prisma, userId: null } as unknown as Context);
    return { prisma, caller };
  };
  const args = (prisma: ReturnType<typeof listing>["prisma"]) =>
    prisma.tournament.findMany.mock.calls[0]![0] as { where: unknown; orderBy: unknown; take: number; select: Record<string, unknown> };

  it("is readable without signing in", async () => {
    const { caller, prisma } = listing();
    await caller.tournament.listPublic();
    expect(prisma.tournament.findMany).toHaveBeenCalledOnce();
  });

  it("leaves out drafts and cancelled tournaments", async () => {
    const { caller, prisma } = listing();
    await caller.tournament.listPublic();
    expect(args(prisma).where).toEqual({ status: { notIn: ["DRAFT", "CANCELLED"] } });
  });

  it("takes the latest when there are too many, and never leaves out one with no dates yet", async () => {
    const { caller, prisma } = listing();
    await caller.tournament.listPublic();
    expect(args(prisma).orderBy).toEqual([{ startDate: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }]);
    expect(args(prisma).take).toBe(300);
  });

  it("selects nothing about the owner", async () => {
    const { caller, prisma } = listing();
    await caller.tournament.listPublic();
    expect(args(prisma).select).not.toHaveProperty("owner");
    expect(JSON.stringify(args(prisma).select)).not.toContain("email");
  });
});
