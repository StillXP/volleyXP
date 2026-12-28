import { describe, expect, it } from "vitest";
import { homePollInterval, homeState, liveMatches, nextMatches, nowPlaying, phoneMatches, stageTag, topPlaces, type HomeStage, type LiveMatch } from "../tournamentHome";
import type { StageMatch } from "../stageView";

const live = (id: string, eventId: string, seed: number | null) => ({ id, eventId, seed }) as LiveMatch;
const ids = (list: LiveMatch[]) => list.map((m) => m.id);
const team = (n: number) => ({ id: `t${n}`, name: `T${n}`, seed: n });
const match = (key: string | null, a: number | null, b: number | null, more: Partial<StageMatch> = {}): StageMatch => ({
  id: key ?? `${a}-${b}`, bracketKey: key, poolId: null, status: "SCHEDULED", team1: a ? team(a) : null, team2: b ? team(b) : null, team1Id: a ? `t${a}` : null, team2Id: b ? `t${b}` : null,
  winnerId: null, nextLoserMatchId: null, scheduledTime: null, court: null, games: [], rules: { bestOf: 1, pointsToWin: 21, pointsToWinLastGame: null }, ...more,
});
const won = (n: number): Partial<StageMatch> => ({ status: "COMPLETED", winnerId: `t${n}` });
const pool = (name: string, teams: number[]) => ({ id: name, name, teams: teams.map((n) => ({ teamId: `t${n}`, name: `T${n}`, seed: n })) });
const stage = (matches: StageMatch[], more: Partial<HomeStage> = {}, pools: HomeStage["data"]["pools"] = []): HomeStage => ({ id: "s", name: "Gold", type: "SINGLE_ELIM", tag: null, day: null, event: { id: "e1", name: "Quads" }, data: { pools, matches }, ...more });

describe("where a tournament stands", () => {
  it.each([
    ["nothing has opened", "PUBLISHED", ["published"], false, "upcoming"],
    ["one event takes teams", "REGISTRATION", ["published", "open"], false, "open"],
    ["sign-up has closed", "REGISTRATION", ["closed"], false, "upcoming"],
    ["a match has started", "IN_PROGRESS", ["live", "open"], false, "live"],
    ["it is between its events", "IN_PROGRESS", ["completed", "closed"], false, "live"],
    ["an event may still open", "IN_PROGRESS", ["completed", "published"], false, "live"],
    ["an event never opened, and its days are over", "IN_PROGRESS", ["completed", "published"], true, "completed"],
    ["every event is over", "IN_PROGRESS", ["completed", "completed"], false, "completed"],
    ["it was called off", "CANCELLED", ["live"], false, "cancelled"],
    ["it has no events", "DRAFT", [], true, "upcoming"],
  ] as const)("when %s", (_when, status, events, past, state) => {
    expect(homeState(status, [...events], past)).toBe(state);
  });
});

describe("the two live matches on a phone", () => {
  it("are the two highest seeds of one event", () => expect(ids(phoneMatches([live("a", "1", 5), live("b", "1", 2), live("c", "1", 1)]))).toEqual(["c", "b"]));
  it("are one from each of two events", () => expect(ids(phoneMatches([live("a", "1", 1), live("b", "1", 2), live("c", "2", 6), live("d", "2", 4)]))).toEqual(["a", "d"]));
  it("are the highest seeds of three events, one from each", () => expect(ids(phoneMatches([live("a", "1", 3), live("b", "2", 1), live("c", "2", 2), live("d", "3", 2)]))).toEqual(["b", "d"]));
  it("put teams without seeds last", () => expect(ids(phoneMatches([live("a", "1", null), live("b", "1", 9)]))).toEqual(["b", "a"]));
});

describe("matches", () => {
  const semis = stage([match("r1-m1", 1, 4, { status: "IN_PROGRESS" }), match("r1-m2", 2, 3), match("r2-m1", null, null)]);

  it("being played have their event, round and best seed", () => {
    expect(liveMatches([semis])).toMatchObject([{ id: "r1-m1", title: "Quads · Semifinal", seed: 1, card: { shortId: "W1", status: "live" } }]);
    expect(nowPlaying([semis])).toBe("Gold · Semifinal");
  });

  it("name their bracket when the event has several", () => {
    const pools = { name: "Pools", type: "ROUND_ROBIN" as const };
    const gold = { name: "Gold bracket", type: "DOUBLE_ELIM" as const };
    const silver = { name: "Silver bracket", type: "SINGLE_ELIM" as const };
    expect([pools, gold, silver].map((s) => stageTag(s, [pools, gold, silver]))).toEqual([null, "Gold", "Silver"]);
    expect(stageTag(gold, [pools, gold])).toBeNull();
    const tagged = { ...semis, tag: "Silver" };
    expect(liveMatches([tagged])[0]!.title).toBe("Quads · Silver · Semifinal");
    expect(nextMatches([tagged])[0]!.round).toBe("Silver · Semifinal");
  });

  it("up next have their teams first, then what they wait for", () => {
    expect(nextMatches([semis]).map((m) => m.teams)).toEqual(["T2 vs T3", "Winner of W1 vs Winner of W2"]);
    expect(nextMatches([semis], 1)).toHaveLength(1);
  });

  it("up next follow their times once they have them", () => {
    const timed = stage([match("r1-m1", 1, 4), match("r1-m2", 2, 3, { scheduledTime: "2027-06-18T10:00:00Z" }), match("r2-m1", null, null)]);
    expect(nextMatches([timed]).map((m) => m.id)).toEqual(["r1-m2", "r1-m1", "r2-m1"]);
  });
});

describe("the top three", () => {
  it("has both losing semifinalists of a single elimination bracket third", () => {
    const over = stage([match("r1-m1", 1, 4, won(1)), match("r1-m2", 2, 3, won(2)), match("r2-m1", 1, 2, won(2))]);
    expect(topPlaces(over).map((p) => [p.place, p.name])).toEqual([[1, "T2"], [2, "T1"], [3, "T3"], [3, "T4"]]);
  });

  it("comes from the standings of one pool, or is each pool's winner", () => {
    const a = pool("Pool A", [1, 2]);
    const b = pool("Pool B", [3, 4]);
    const played = [match(null, 1, 2, { poolId: "Pool A", ...won(2) }), match(null, 3, 4, { poolId: "Pool B", ...won(3) })];
    expect(topPlaces(stage(played.slice(0, 1), { type: "ROUND_ROBIN" }, [a]))).toEqual([{ place: 1, pool: null, name: "T2", seed: 2 }, { place: 2, pool: null, name: "T1", seed: 1 }]);
    expect(topPlaces(stage(played, { type: "POOL_PLAY" }, [a, b])).map((p) => [p.pool, p.name])).toEqual([["Pool A", "T2"], ["Pool B", "T3"]]);
  });
});

it("checks for scores often while a match is on, less often before, and not once it's over", () => {
  expect(homePollInterval({ state: "live", live: [1] })).toBe(3_000);
  expect(homePollInterval({ state: "open", live: [] })).toBe(15_000);
  expect(homePollInterval({ state: "completed", live: [] })).toBe(false);
  expect(homePollInterval(undefined)).toBe(false);
});
