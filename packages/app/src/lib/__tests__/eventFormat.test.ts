import { describe, expect, it } from "vitest";
import { formatTemplateInput, readStages, stagesInput } from "../eventFormat";
import { matchFormatInput, readMatchFormat } from "../matchFormat";

const to21 = { sets: 3 as const, pointsToWin: 21, pointsToWinLastGame: 15 };
const to28 = { sets: 1 as const, pointsToWin: 28 };
const pools = { key: "a", name: "Pools", type: "POOL_PLAY" as const, poolSize: 4, matchFormat: { sets: 2 as const, pointsToWin: 21 }, next: [{ place: 1, to: "b" }, { place: 2, to: "b" }] };
const gold = { key: "b", name: "Gold bracket", type: "DOUBLE_ELIM" as const, day: 2, matchFormat: { ...to21, losers: to28, rounds: [{ side: "losers" as const, roundsFromEnd: 0, ...to21 }] } };

describe("matchFormatInput", () => {
  it("takes a losers bracket and rounds that differ", () => {
    expect(matchFormatInput.parse(gold.matchFormat)).toEqual(gold.matchFormat);
  });

  it.each([
    ["best of 4", { ...to21, sets: 4 }],
    ["0 points", { ...to21, pointsToWin: 0 }],
    ["two changes at one round", { ...to28, rounds: [1, 1].map((roundsFromEnd) => ({ side: "winners", roundsFromEnd, ...to21 })) }],
  ])("rejects %s", (_name, value) => {
    expect(matchFormatInput.safeParse(value).success).toBe(false);
  });

  it.each([null, undefined, { sets: "3" }])("reads %s as no format of its own", (value) => {
    expect(readMatchFormat(value)).toBeNull();
  });
});

describe("stagesInput", () => {
  it("accepts pools that feed a bracket on a later day", () => {
    const [a, b] = stagesInput.parse([pools, gold]);
    expect(a).toMatchObject({ day: 1, poolSize: 4, next: [{ place: 1, andBelow: false, to: "b" }, { place: 2, andBelow: false, to: "b" }] });
    expect(b).toMatchObject({ day: 2, poolSize: null, next: [] });
  });

  it("accepts a bracket that sends everyone else on, and a stage nothing leads to", () => {
    const first = { key: "a", name: "Open", type: "SINGLE_ELIM", next: [{ place: 3, andBelow: true, to: "b" }] };
    expect(stagesInput.safeParse([first, { ...pools, key: "b", next: [] }, { ...gold, key: "c", day: 1 }]).success).toBe(true);
  });

  const single = { key: "b", name: "Silver", type: "SINGLE_ELIM" };
  it.each([
    ["two stages with one key", [pools, { ...gold, key: "a" }]],
    ["pools without a size", [{ ...pools, poolSize: null, next: [] }]],
    ["pools bigger than a pool sheet", [{ ...pools, poolSize: 9, next: [] }]],
    ["a bracket with a pool size", [{ ...gold, poolSize: 4 }]],
    ["a link to a missing stage", [pools]],
    ["a link back", [gold, pools]],
    ["a stage that feeds itself", [{ ...pools, next: [{ place: 1, to: "a" }] }]],
    ["one place sent to two stages", [{ ...pools, next: [{ place: 1, to: "b" }, { place: 1, to: "b" }] }, gold]],
    ["a place past the pool's size", [{ ...pools, next: [{ place: 5, to: "b" }] }, gold]],
    ["4th place in a bracket", [{ ...single, key: "a", next: [{ place: 4, to: "b" }] }, gold]],
    ["everyone from the runner-up down", [{ ...single, key: "a", next: [{ place: 2, andBelow: true, to: "b" }] }, gold]],
    ["a stage before the one that feeds it", [{ ...pools, day: 3 }, gold]],
    ["2 sets in a bracket", [{ ...single, matchFormat: { sets: 2, pointsToWin: 21 } }]],
    ["2 sets in a bracket round", [{ ...single, matchFormat: { ...to28, rounds: [{ side: "winners", roundsFromEnd: 0, sets: 2, pointsToWin: 21 }] } }]],
    ["a losers bracket in single elimination", [{ ...single, matchFormat: { ...to21, losers: to28 } }]],
    ["rounds in a pool", [{ ...pools, next: [], matchFormat: { ...to28, rounds: [{ side: "winners", roundsFromEnd: 0, ...to21 }] } }]],
  ])("rejects %s", (_name, value) => {
    expect(stagesInput.safeParse(value).success).toBe(false);
  });

  it("reads malformed stages as null", () => {
    expect(readStages([{ key: "a" }])).toBeNull();
  });
});

describe("formatTemplateInput", () => {
  const template = { name: "Pools to Gold", teamSize: 4, entryCap: 16, days: 2, stages: [pools, gold] };

  it("accepts a whole format", () => {
    expect(formatTemplateInput.safeParse(template).success).toBe(true);
  });

  it.each([
    ["no stages", { ...template, stages: [] }],
    ["a stage past its last day", { ...template, days: 1 }],
    ["a blank name", { ...template, name: " " }],
    ["one team", { ...template, entryCap: 1 }],
  ])("rejects %s", (_name, value) => {
    expect(formatTemplateInput.safeParse(value).success).toBe(false);
  });
});
