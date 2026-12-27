import { describe, expect, it } from "vitest";
import { byPoolName, poolFinished, poolStandings, type StandingMatch } from "../poolStandings";

const teams = ["a", "b", "c", "d"].map((teamId, i) => ({ teamId, name: teamId.toUpperCase(), seed: i + 1 }));
/** A finished match, from its set scores. The team that took more sets wins; level is a draw. */
const match = (team1Id: string, team2Id: string, ...sets: [number, number][]): StandingMatch => {
  const games = sets.map(([team1Score, team2Score]) => ({ team1Score, team2Score, winnerId: team1Score > team2Score ? team1Id : team2Id }));
  const lead = games.filter((g) => g.winnerId === team1Id).length - games.filter((g) => g.winnerId === team2Id).length;
  return { status: "COMPLETED", team1Id, team2Id, winnerId: lead > 0 ? team1Id : lead < 0 ? team2Id : null, games };
};
const order = (matches: StandingMatch[]) => poolStandings(teams, matches).map((t) => t.teamId).join("");

describe("poolStandings", () => {
  it("is in seed order before anything is played", () => {
    expect(order([])).toBe("abcd");
    expect(poolStandings(teams, []).map((t) => t.rank)).toEqual([1, 2, 3, 4]);
  });

  it("adds up matches, sets and points", () => {
    const [d] = poolStandings(teams, [match("d", "a", [21, 15], [18, 21], [15, 12]), match("b", "d", [10, 21], [12, 21])]);
    expect(d).toEqual({ teamId: "d", name: "D", seed: 4, rank: 1, wins: 2, losses: 0, draws: 0, setsWon: 4, setsLost: 1, pointsWon: 96, pointsLost: 70 });
  });

  it("puts match wins before sets", () => {
    // B won twice in three sets; A won once in two and lost none.
    expect(order([match("a", "c", [21, 1], [21, 1]), match("b", "d", [21, 19], [19, 21], [15, 13]), match("b", "c", [21, 19], [19, 21], [15, 13])])[0]).toBe("b");
  });

  it("counts a draw as half a win", () => {
    // C: one win, one loss. D: two draws. Level on wins and sets, so points decide.
    const matches = [match("c", "a", [21, 19], [21, 19]), match("c", "b", [19, 21], [19, 21]), match("d", "a", [21, 5], [19, 21]), match("d", "b", [21, 5], [19, 21])];
    const table = poolStandings(teams, matches);
    expect(table.find((t) => t.teamId === "d")).toMatchObject({ wins: 0, losses: 0, draws: 2, setsWon: 2, setsLost: 2 });
    expect(table.map((t) => t.teamId).join("")).toBe("bdca");
  });

  it("splits level teams by set ratio, not by sets won", () => {
    // C is 2-0 in sets, D is 2-1.
    expect(order([match("d", "a", [21, 2], [19, 21], [15, 2]), match("c", "b", [21, 19], [21, 19])]).slice(0, 2)).toBe("cd");
  });

  it("then by point difference, then by seed", () => {
    expect(order([match("c", "a", [21, 19]), match("d", "b", [21, 10])])).toBe("dcab");
    expect(order([match("c", "a", [21, 15]), match("d", "b", [21, 15])])).toBe("cdab");
  });

  it("ignores matches still being played, and cancelled ones", () => {
    const live = { ...match("d", "a", [21, 3]), status: "IN_PROGRESS" as const, winnerId: null };
    expect(order([live, { ...live, status: "CANCELLED" }])).toBe("abcd");
  });

  it("gives a forfeit's winner the match, with only the finished sets", () => {
    const forfeit: StandingMatch = { status: "COMPLETED", team1Id: "a", team2Id: "d", winnerId: "d", games: [{ team1Score: 9, team2Score: 4, winnerId: null }] };
    expect(poolStandings(teams, [forfeit])[0]).toMatchObject({ teamId: "d", wins: 1, setsWon: 0, pointsWon: 0 });
  });
});

describe("poolFinished", () => {
  it("needs every match played or cancelled, and at least one", () => {
    expect(poolFinished([])).toBe(false);
    expect(poolFinished([{ status: "COMPLETED" }, { status: "SCHEDULED" }])).toBe(false);
    expect(poolFinished([{ status: "COMPLETED" }, { status: "CANCELLED" }])).toBe(true);
  });
});

it("reads Pool 10 after Pool 9", () => {
  expect(["Pool 10", "Pool 9", "Pool 1"].map((name) => ({ name })).sort(byPoolName).map((p) => p.name)).toEqual(["Pool 1", "Pool 9", "Pool 10"]);
});
