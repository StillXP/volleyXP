import { describe, expect, it, vi } from "vitest";

// The real client opens a connection pool on import; the tests inject a fake instead.
vi.mock("../../lib/prisma", () => ({ prisma: {} }));

import { Prisma } from "../../generated/prisma/client";
import { appRouter } from "../root";
import { createCallerFactory, type Context } from "../trpc";
import { ownedFindFirst } from "./helpers";

const OWNER = "user-owner";
const first = { place: 1, amount: 500, label: "1st Place" };
const second = { place: 2, amount: 250 };

type Args = { data: Record<string, unknown> };

function setup(userId: string | null) {
  const prisma = {
    tournament: { findFirst: ownedFindFirst({ t1: OWNER }) },
    event: {
      findFirst: ownedFindFirst({ e1: OWNER }),
      create: vi.fn(async (_args: Args) => ({ id: "e1" })),
      update: vi.fn(async (_args: Args) => ({ id: "e1" })),
    },
    tournamentCourt: { findMany: vi.fn(async () => []) },
    eventCourt: { createMany: vi.fn(async () => ({})) },
    // The transaction callback gets the same fake as its client.
    $transaction: vi.fn(async (run: (client: unknown) => Promise<unknown>): Promise<unknown> => run(prisma)),
  };
  const caller = createCallerFactory(appRouter)({ prisma, userId } as unknown as Context);
  return { prisma, caller };
}

const event = { tournamentId: "t1", name: "Doubles", teamSize: 2 };

describe("setting an event's prizes", () => {
  it.each([
    [null, "UNAUTHORIZED"],
    ["user-stranger", "NOT_FOUND"],
  ])("rejects %s, who doesn't own the event", async (userId, code) => {
    const { caller, prisma } = setup(userId);
    await expect(caller.event.create({ ...event, payouts: [first] })).rejects.toMatchObject({ code });
    await expect(caller.event.update({ id: "e1", payouts: [first] })).rejects.toMatchObject({ code });
    expect(prisma.event.create).not.toHaveBeenCalled();
    expect(prisma.event.update).not.toHaveBeenCalled();
  });

  it("saves them in place order", async () => {
    const { caller, prisma } = setup(OWNER);
    await caller.event.create({ ...event, payouts: [second, first] });
    await caller.event.update({ id: "e1", payouts: [second, first] });
    expect(prisma.event.create.mock.calls[0]![0].data.payouts).toEqual([first, second]);
    expect(prisma.event.update.mock.calls[0]![0].data.payouts).toEqual([first, second]);
  });

  it.each([["null", null], ["an empty list", []]])("clears them with %s", async (_name, payouts) => {
    const { caller, prisma } = setup(OWNER);
    await caller.event.update({ id: "e1", payouts });
    expect(prisma.event.update.mock.calls[0]![0].data.payouts).toBe(Prisma.DbNull);
  });

  it("leaves them alone when an update doesn't mention them", async () => {
    const { caller, prisma } = setup(OWNER);
    await caller.event.update({ id: "e1", name: "Coed Doubles" });
    expect(prisma.event.update.mock.calls[0]![0].data.payouts).toBeUndefined();
  });

  it("rejects two prizes for one place", async () => {
    const { caller, prisma } = setup(OWNER);
    await expect(caller.event.update({ id: "e1", payouts: [first, { place: 1, amount: 100 }] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(prisma.event.update).not.toHaveBeenCalled();
  });
});
