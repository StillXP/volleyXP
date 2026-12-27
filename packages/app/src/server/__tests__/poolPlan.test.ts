import { describe, expect, it } from "vitest";
import { planPools, poolCount, roundRobin } from "../poolPlan";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`);
const pairs = (n: number) => roundRobin(ids(n)).map((m) => `${m.team1Id}-${m.team2Id}`);

describe("roundRobin", () => {
  it.each([2, 3, 4, 5, 6, 7, 8])("has %i teams meet each other once, with the better seed first", (n) => {
    const all = pairs(n);
    expect(all).toHaveLength((n * (n - 1)) / 2);
    expect(new Set(all).size).toBe(all.length);
    for (const m of roundRobin(ids(n))) expect(Number(m.team1Id.slice(1))).toBeLessThan(Number(m.team2Id.slice(1)));
  });

  it.each([3, 4, 5, 6, 7, 8])("plays a team at most once a round (%i teams)", (n) => {
    const perRound = Math.floor(n / 2);
    const matches = roundRobin(ids(n));
    for (let i = 0; i < matches.length; i += perRound) {
      const playing = matches.slice(i, i + perRound).flatMap((m) => [m.team1Id, m.team2Id]);
      expect(new Set(playing).size).toBe(perRound * 2);
    }
  });

  it("starts with the top seed against the lowest and saves the top two for the last round", () => {
    expect(pairs(4)).toEqual(["t1-t4", "t2-t3", "t1-t3", "t2-t4", "t1-t2", "t3-t4"]);
  });
});

describe("poolCount", () => {
  it.each([[16, 4, 4], [17, 4, 5], [5, 4, 2], [3, 8, 1], [128, 4, 32], [3, 3, 1]])("splits %i teams, %i a pool at most, into %i", (teams, size, count) => {
    expect(poolCount(teams, size)).toEqual({ count });
  });

  it.each([[1, 4], [0, 4], [3, 2], [20, 9]])("refuses %i teams with %i a pool", (teams, size) => {
    expect(poolCount(teams, size)).toHaveProperty("problem");
  });

  it("never leaves a pool too big or with one team", () => {
    for (let teams = 2; teams <= 128; teams++) {
      for (let size = 2; size <= 8; size++) {
        const plan = poolCount(teams, size);
        if ("problem" in plan) continue;
        const sizes = planPools(ids(teams), plan.count).map((p) => p.teamIds.length);
        expect(Math.max(...sizes)).toBeLessThanOrEqual(size);
        expect(Math.min(...sizes)).toBeGreaterThanOrEqual(2);
        expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe("planPools", () => {
  it("deals the seeds back and forth", () => {
    expect(planPools(ids(9), 3).map((p) => [p.name, ...p.teamIds])).toEqual([
      ["Pool A", "t1", "t6", "t7"],
      ["Pool B", "t2", "t5", "t8"],
      ["Pool C", "t3", "t4", "t9"],
    ]);
  });

  it("keeps teams from the same earlier pool apart when it can", () => {
    // First and second from pools w, x, y and z, into two pools of four.
    const teams = ["w1", "x1", "y1", "z1", "w2", "x2", "y2", "z2"];
    const group = (id: string) => id[0]!;
    for (const pool of planPools(teams, 4, group)) expect(new Set(pool.teamIds.map(group)).size).toBe(2);
    // Without the earlier pools, the usual back and forth.
    expect(planPools(teams, 4)[3]!.teamIds).toEqual(["z1", "w2"]);
  });

  it("deals everyone in even when some must meet again", () => {
    const pools = planPools(ids(8), 2, () => "same");
    expect(pools.flatMap((p) => p.teamIds).sort()).toEqual(ids(8).sort());
  });

  it("numbers the pools once letters run out", () => {
    expect(planPools(ids(52), 26).at(-1)!.name).toBe("Pool Z");
    expect(planPools(ids(54), 27).map((p) => p.name).slice(-1)).toEqual(["Pool 27"]);
  });
});
