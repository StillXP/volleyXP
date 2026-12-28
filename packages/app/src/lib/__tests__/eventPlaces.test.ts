import { describe, expect, it } from "vitest";
import { planBracket } from "../../server/bracketPlan";
import { eventPlaces, teamRecord, type PlayedStage } from "../eventPlaces";
import type { FlowMatch } from "../stageFlow";

/** A finished bracket of these teams, the one listed first always winning. */
function bracket(id: string, teams: string[], type: "SINGLE_ELIM" | "DOUBLE_ELIM", next: PlayedStage["next"] = []): PlayedStage {
  const plan = planBracket(teams.map((t, i) => ({ id: t, name: t, seed: i + 1 })), type === "DOUBLE_ELIM" ? "double" : "single");
  const byKey = new Map(plan.map((p) => [p.key, {
    poolId: null, bracketKey: p.key, status: "SCHEDULED", winnerId: null, games: [],
    team1Id: p.team1.kind === "team" ? p.team1.teamId : null,
    team2Id: p.team2.kind === "team" ? p.team2.teamId : null,
    nextLoserMatchId: p.loserTo?.matchKey ?? null,
  } as FlowMatch]));
  for (let moved = true; moved; ) {
    moved = false;
    for (const p of plan) {
      const m = byKey.get(p.key)!;
      if (m.winnerId || !m.team1Id || !m.team2Id) continue;
      const [winner, loser] = teams.indexOf(m.team1Id) < teams.indexOf(m.team2Id) ? [m.team1Id, m.team2Id] : [m.team2Id, m.team1Id];
      Object.assign(m, { winnerId: winner, status: "COMPLETED" });
      for (const [to, team] of [[p.winnerTo, winner], [p.loserTo, loser]] as const) if (to) byKey.get(to.matchKey)![to.slot === 1 ? "team1Id" : "team2Id"] = team;
      moved = true;
    }
  }
  return { id, type, pools: [], matches: [...byKey.values()], next };
}

/** Finished pools whose teams end in the order given. */
const pools = (id: string, names: Record<string, string[]>, next: PlayedStage["next"] = []): PlayedStage => ({
  id, type: "POOL_PLAY", next,
  pools: Object.entries(names).map(([name, teams]) => ({ id: name, name, teams: teams.map((teamId, i) => ({ teamId, name: teamId, seed: i + 1 })) })),
  matches: Object.entries(names).flatMap(([poolId, teams]) =>
    teams.flatMap((a, i) => teams.slice(i + 1).map((b): FlowMatch => ({ poolId, bracketKey: null, nextLoserMatchId: null, team1Id: b, team2Id: a, status: "COMPLETED", winnerId: a, games: [] })))
  ),
});

const teams = (n: number, prefix = "t") => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`);
/** How many teams are on each place: "1×1 2×1 3×2". */
const shape = (places: Map<string, number | null>) => {
  const all = [...places.values()];
  return [...new Set(all)].sort((a, b) => (a ?? 99) - (b ?? 99)).map((p) => `${p}×${all.filter((x) => x === p).length}`).join(" ");
};

describe("eventPlaces", () => {
  it.each([
    ["SINGLE_ELIM", 16, "1×1 2×1 3×2 5×4 9×8"],
    ["SINGLE_ELIM", 6, "1×1 2×1 3×2 5×2"],
    ["DOUBLE_ELIM", 8, "1×1 2×1 3×1 4×1 5×2 7×2"],
    ["DOUBLE_ELIM", 16, "1×1 2×1 3×1 4×1 5×2 7×2 9×4 13×4"],
  ] as const)("shares a place between teams that go out together: %s of %i", (type, n, expected) => {
    expect(shape(eventPlaces([bracket("b", teams(n), type)]))).toBe(expected);
  });

  it("puts the Silver winner after every Gold team, and those out in pools last", () => {
    const names = { A: teams(5, "a"), B: teams(5, "b") };
    const places = eventPlaces([
      pools("p", names, [{ place: 1, toStageId: "g" }, { place: 2, toStageId: "g" }, { place: 3, toStageId: "s" }, { place: 4, toStageId: "s" }]),
      // Silver is made first, so it's the places that lead to it that decide.
      bracket("s", ["a3", "b3", "a4", "b4"], "SINGLE_ELIM"),
      bracket("g", ["a1", "b1", "a2", "b2"], "SINGLE_ELIM"),
    ]);
    expect(places.get("a1")).toBe(1);
    expect(places.get("b2")).toBe(3);
    expect(places.get("a3")).toBe(5);
    expect([places.get("a5"), places.get("b5")]).toEqual([9, 9]);
    expect(places.size).toBe(10);
  });

  it("keeps a bracket's top places ahead of the consolation bracket it feeds", () => {
    const all = teams(8);
    const places = eventPlaces([
      bracket("m", all, "SINGLE_ELIM", [5, 6, 7, 8].map((place) => ({ place, toStageId: "c" }))),
      bracket("c", all.slice(4), "SINGLE_ELIM"),
    ]);
    expect(all.map((t) => places.get(t))).toEqual([1, 2, 3, 3, 5, 6, 7, 7]);
  });

  it("ranks one pool in full, and shares places between several", () => {
    expect([...eventPlaces([pools("p", { A: teams(4) })]).values()]).toEqual([1, 2, 3, 4]);
    expect(shape(eventPlaces([pools("p", { A: teams(3, "a"), B: teams(3, "b") })]))).toBe("1×2 3×2 5×2");
  });

  it("gives no place when the final was never settled", () => {
    const stage = bracket("b", teams(4), "SINGLE_ELIM");
    stage.matches = stage.matches.map((m) => (m.nextLoserMatchId === null && m.team1Id === "t1" && m.team2Id === "t2" ? { ...m, status: "CANCELLED", winnerId: null } : m));
    expect(shape(eventPlaces([stage]))).toBe("null×4");
    expect(eventPlaces([])).toEqual(new Map());
  });
});

describe("teamRecord", () => {
  const match = (status: FlowMatch["status"], winnerId: string | null, team1Id = "a", team2Id = "b") => ({ status, winnerId, team1Id, team2Id });
  it("counts a team's own finished matches, with a drawn one apart", () => {
    expect(teamRecord("a", [match("COMPLETED", "a"), match("COMPLETED", "b"), match("COMPLETED", null), match("CANCELLED", null), match("IN_PROGRESS", null), match("COMPLETED", "c", "c", "d")])).toEqual({ wins: 1, losses: 1, draws: 1 });
  });
});
