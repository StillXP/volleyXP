import { describe, expect, it } from "vitest";
import { planBracket } from "../../server/bracketPlan";
import { bracketPlacings, incomingTeams, type FlowMatch, type FlowStage } from "../stageFlow";

/** Plays a bracket out, the better seed always winning, and returns its matches as stored. */
function bracket(n: number, format: "single" | "double", upTo = Infinity): FlowMatch[] {
  const teams = Array.from({ length: n }, (_, i) => ({ id: `t${i + 1}`, name: `T${i + 1}`, seed: i + 1 }));
  const plan = planBracket(teams, format);
  const byKey = new Map(plan.map((p) => [p.key, {
    poolId: null, bracketKey: p.key, status: "SCHEDULED", winnerId: null, games: [],
    team1Id: p.team1.kind === "team" ? p.team1.teamId : null,
    team2Id: p.team2.kind === "team" ? p.team2.teamId : null,
    nextLoserMatchId: p.loserTo?.matchKey ?? null,
  } as FlowMatch]));
  const seed = (id: string) => Number(id.slice(1));
  let played = 0;
  for (let moved = true; moved; ) {
    moved = false;
    for (const p of plan) {
      const m = byKey.get(p.key)!;
      if (m.winnerId || !m.team1Id || !m.team2Id || played >= upTo) continue;
      const [winner, loser] = seed(m.team1Id) < seed(m.team2Id) ? [m.team1Id, m.team2Id] : [m.team2Id, m.team1Id];
      Object.assign(m, { winnerId: winner, status: "COMPLETED" });
      for (const [to, id] of [[p.winnerTo, winner], [p.loserTo, loser]] as const) if (to) byKey.get(to.matchKey)![to.slot === 1 ? "team1Id" : "team2Id"] = id;
      played += 1;
      moved = true;
    }
  }
  return [...byKey.values()];
}
const ids = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`);

describe("bracketPlacings", () => {
  it.each([2, 3, 4, 5, 6, 8, 13, 16])("places every team once, best first (%i teams)", (n) => {
    for (const format of ["single", "double"] as const) {
      const placed = bracketPlacings(bracket(n, format))!;
      expect([...placed].sort()).toEqual(ids(n).sort());
      expect(placed.slice(0, Math.min(n, 4))).toEqual(ids(n).slice(0, 4));
    }
  });

  it("is null until the final is played", () => {
    expect(bracketPlacings([])).toBeNull();
    expect(bracketPlacings(bracket(4, "single", 2))).toBeNull();
    expect(bracketPlacings(bracket(4, "double", 5))).toBeNull();
  });
});

describe("incomingTeams", () => {
  /** Pools whose teams finish in the order given. */
  const pools = (names: Record<string, string[]>, next: FlowStage["next"], finished = true): FlowStage => ({
    id: "pools", name: "Pools", type: "POOL_PLAY", next,
    pools: Object.entries(names).map(([name, teams]) => ({ id: name, name, teams: teams.map((teamId, i) => ({ teamId, name: teamId, seed: teams.length - i })) })),
    matches: Object.entries(names).flatMap(([poolId, teams]) =>
      teams.flatMap((a, i) => teams.slice(i + 1).map((b): FlowMatch => ({
        poolId, bracketKey: null, nextLoserMatchId: null, team1Id: b, team2Id: a, status: finished ? "COMPLETED" : "SCHEDULED", winnerId: finished ? a : null, games: [],
      })))
    ),
  });
  const two = { "Pool B": ["b1", "b2", "b3"], "Pool A": ["a1", "a2", "a3"] };
  const place = (n: number, andBelow = false) => ({ place: n, andBelow });

  it("takes the linked places from each pool, first places first", () => {
    const { teams, waitingFor } = incomingTeams([pools(two, [place(2), place(1)])]);
    expect(waitingFor).toEqual([]);
    expect(teams.map((t) => [t.teamId, t.from, t.group])).toEqual([
      ["a1", "1st, Pool A", "Pool A"], ["b1", "1st, Pool B", "Pool B"], ["a2", "2nd, Pool A", "Pool A"], ["b2", "2nd, Pool B", "Pool B"],
    ]);
  });

  it("waits for every stage that feeds it", () => {
    const second = { ...pools({ "Pool A": ["x", "y"] }, [place(1)], false), name: "Sunday pools" };
    expect(incomingTeams([pools(two, [place(1)]), second])).toEqual({ waitingFor: ["Sunday pools"], teams: [] });
  });

  it("sends on a bracket's runner-up, and everyone else in the order they finished", () => {
    const from = (next: FlowStage["next"]): FlowStage => ({ id: "g", name: "Open", type: "SINGLE_ELIM", pools: [], matches: bracket(8, "single"), next });
    expect(incomingTeams([from([place(2)])]).teams.map((t) => [t.teamId, t.from])).toEqual([["t2", "Runner-up, Open"]]);
    expect(incomingTeams([from([place(3, true)])]).teams.map((t) => t.teamId)).toEqual(["t3", "t4", "t5", "t6", "t7", "t8"]);
  });

  it("mixes several stages by place", () => {
    const open: FlowStage = { id: "g", name: "Open", type: "SINGLE_ELIM", pools: [], matches: bracket(4, "single"), next: [place(1)] };
    expect(incomingTeams([pools(two, [place(1), place(2)]), open]).teams.map((t) => t.teamId)).toEqual(["a1", "b1", "t1", "a2", "b2"]);
  });
});
