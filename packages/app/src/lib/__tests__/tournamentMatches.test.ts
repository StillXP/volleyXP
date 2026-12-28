import { describe, expect, it } from "vitest";
import { bracketView } from "@volleyxp/core";
import type { HomeStage } from "../tournamentHome";
import { byStart, filterMatches, listMatches, matchDays, matchesPollInterval, today, type ListedMatch } from "../tournamentMatches";
import type { StageMatch } from "../stageView";

const team = (n: number) => ({ id: `t${n}`, name: `Team ${n}`, seed: n });
const match = (id: string, status: StageMatch["status"], more: Partial<StageMatch> = {}): StageMatch => ({
  id, bracketKey: null, poolId: "p", status, team1: team(1), team2: team(2), team1Id: "t1", team2Id: "t2", winnerId: status === "COMPLETED" ? "t1" : null,
  nextLoserMatchId: null, scheduledTime: null, court: null, games: [], rules: { bestOf: 1, pointsToWin: 21, pointsToWinLastGame: null }, ...more,
});
const stage = (id: string, day: string | null, matches: StageMatch[], more: Partial<HomeStage> = {}): HomeStage => ({
  id, name: "Pools", type: "ROUND_ROBIN", tag: null, day, event: { id: `e-${id}`, name: id }, data: { pools: [{ id: "p", name: "Pool A", teams: [] }], matches }, ...more,
});
const ids = (list: ListedMatch[]) => list.map((m) => m.id);
const listed = (id: string, more: Partial<ListedMatch> = {}): ListedMatch => ({
  id, eventId: "e1", title: id, day: "2027-06-19", time: null,
  card: { status: "upcoming", team1: { name: "High Tide", placeholder: false, winner: false }, team2: { name: "Winner of W1", placeholder: true, winner: false } }, ...more,
});

describe("the order of a tournament's matches", () => {
  it("is being played, then to come, then finished, without called-off ones", () => {
    const list = listMatches([stage("Coed", null, [match("done", "COMPLETED"), match("off", "CANCELLED"), match("next", "SCHEDULED"), match("now", "IN_PROGRESS")])]);
    expect(ids(list)).toEqual(["now", "next", "done"]);
    expect(list[0]!.title).toBe("Coed · Pool A");
    expect(listMatches([stage("Coed", null, [match("now", "IN_PROGRESS")], { tag: "Gold pools" })])[0]!.title).toBe("Coed · Gold pools · Pool A");
  });

  it("goes by day, then time, for what is to come, and has the latest results first", () => {
    const at = (time: string) => ({ scheduledTime: `2027-06-19T${time}:00Z` });
    const began = (time: string) => ({ actualStartTime: `2027-06-19T${time}:00Z` });
    const saturday = stage("Sat", "2027-06-19", [match("untimed", "SCHEDULED"), match("late", "SCHEDULED", at("15:00")), match("early", "SCHEDULED", at("09:00")), match("first", "COMPLETED", began("08:00")), match("second", "COMPLETED", began("08:30"))]);
    const friday = stage("Fri", "2027-06-18", [match("friday", "SCHEDULED"), match("before", "COMPLETED", began("23:00"))]);
    expect(ids(listMatches([saturday, friday]))).toEqual(["friday", "early", "late", "untimed", "second", "first", "before"]);
  });

  it("names where a team comes from in short, and leaves the time to the heading", () => {
    const list = listMatches([stage("Open", null, [
      match("a", "SCHEDULED", { bracketKey: "r1-m1", poolId: null, team1: team(1), team2: team(4) }),
      match("b", "SCHEDULED", { bracketKey: "r1-m2", poolId: null, team1: team(2), team2: team(3) }),
      match("f", "SCHEDULED", { bracketKey: "r2-m1", poolId: null, team1: null, team2: null, team1Id: null, team2Id: null, scheduledTime: "2027-06-19T09:00:00Z" }),
    ], { type: "SINGLE_ELIM" })]);
    const final = list.find((m) => m.id === "f")!;
    expect([final.card.team1.name, final.card.team2.name]).toEqual(["Winner of W1", "Winner of W2"]);
    expect(final.card).not.toHaveProperty("startTime");
    expect(final.time).toBe("2027-06-19T09:00:00Z");
  });
});

describe("finding matches", () => {
  const list = [listed("a"), listed("b", { eventId: "e2" }), listed("c", { day: "2027-06-20" }), listed("d", { day: null })];

  it("goes by event, by day and by part of a team's name", () => {
    expect(ids(filterMatches(list, { query: "", event: "e2", day: "" }))).toEqual(["b"]);
    expect(ids(filterMatches(list, { query: "", day: "2027-06-20" }))).toEqual(["c"]);
    expect(ids(filterMatches(list, { query: " TIDE " }))).toEqual(["a", "b", "c", "d"]);
  });

  it("doesn't take a place still to be filled for a team", () => expect(filterMatches(list, { query: "winner" })).toEqual([]));

  it("offers the days that have matches", () => expect(matchDays([...list].reverse())).toEqual(["2027-06-19", "2027-06-20"]));

  it("takes today from the device's own clock", () => expect(today(new Date(2027, 5, 9, 23, 30))).toBe("2027-06-09"));
});

describe("headings over matches", () => {
  const time = new Date(2027, 5, 19, 10, 30);
  const list = [listed("a", { time }), listed("b", { time }), listed("c", { time: new Date(2027, 5, 19, 11, 15) }), listed("d")];

  it("are the times they start", () => expect(byStart(list, false).map((g) => [g.label, ids(g.matches)])).toEqual([["10:30 AM", ["a", "b"]], ["11:15 AM", ["c"]], ["Time not set", ["d"]]]));
  it("are left out when no match has a time", () => expect(byStart([listed("a"), listed("b")], false)).toMatchObject([{ label: "" }]));
  it("have the day when several are listed", () => expect(byStart(list, true).map((g) => g.label)).toEqual(["Sat, Jun 19 · 10:30 AM", "Sat, Jun 19 · 11:15 AM", "Sat, Jun 19 · Time not set"]));
});

it("checks for scores often while a match is on, less often between matches, and not once it's over", () => {
  expect(matchesPollInterval({ over: false, matches: [{ card: { status: "live" } }] })).toBe(3_000);
  expect(matchesPollInterval({ over: false, matches: [] })).toBe(15_000);
  expect(matchesPollInterval({ over: true, matches: [] })).toBe(false);
  expect(matchesPollInterval(undefined)).toBe(false);
});

it.each(["single", "double"] as const)("a %s elimination bracket of any size says which match each team comes from", (format) => {
  for (let size = 3; size <= 33; size++) {
    const { matches } = bracketView(Array.from({ length: size }, (_, i) => team(i + 1)), [], format);
    const shown = new Set(Object.values(matches).map((m) => m.shortId));
    for (const m of Object.values(matches)) for (const side of [m.team1, m.team2]) {
      if (!side.placeholder) continue;
      const from = /^(?:Winner|Loser) of (?:.* - )?(\S+)$/.exec(side.name)?.[1];
      expect(from !== undefined && shown.has(from), `${size} teams, ${m.shortId}: "${side.name}"`).toBe(true);
    }
  }
});
