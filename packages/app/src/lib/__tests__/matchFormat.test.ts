import { describe, expect, it } from "vitest";
import { planBracket } from "../../server/bracketPlan";
import { bracketPlace, rulesFor, type MatchFormat } from "../matchFormat";

const event = { bestOf: 3, pointsToWin: 25, pointsToWinLastGame: 15 };
const keysOf = (teams: number, format: "single" | "double") =>
  planBracket(Array.from({ length: teams }, (_, i) => ({ id: `t${i + 1}`, name: `T${i + 1}`, seed: i + 1 })), format).map((m) => m.key);

describe("bracketPlace", () => {
  const single = keysOf(8, "single");
  const double = keysOf(8, "double");

  it.each([
    ["r3-m1", single, "winners", 0],
    ["r2-m2", single, "winners", 1],
    ["r1-m1", single, "winners", 2],
    ["gf-m1", double, "winners", 0],
    ["r3-m1", double, "winners", 1],
    ["r1-m4", double, "winners", 3],
    ["lb-r4-m1", double, "losers", 0],
    ["lb-r1-m2", double, "losers", 3],
  ])("counts %s back from its side's last round", (key, keys, side, roundsFromEnd) => {
    expect(keys).toContain(key);
    expect(bracketPlace(key, keys)).toEqual({ side, roundsFromEnd });
  });

  it.each([2, 3, 5, 6, 12, 17])("covers every round of a double-elimination bracket with byes (%i teams)", (n) => {
    const keys = keysOf(n, "double");
    for (const key of keys) expect(bracketPlace(key, keys)!.roundsFromEnd).toBeGreaterThanOrEqual(0);
    expect(keys.filter((k) => { const p = bracketPlace(k, keys)!; return p.side === "winners" && p.roundsFromEnd === 0; })).toEqual([n === 2 ? "r1-m1" : "gf-m1"]); // two teams just play one final
  });

  it("is null for a pool match", () => {
    expect(bracketPlace(null, [null, null])).toBeNull();
  });
});

describe("rulesFor", () => {
  const to21 = { sets: 3 as const, pointsToWin: 21, pointsToWinLastGame: 15 };
  const to28 = { sets: 1 as const, pointsToWin: 28 };
  const at = (side: "winners" | "losers", roundsFromEnd: number) => ({ side, roundsFromEnd });
  const best3 = { bestOf: 3, pointsToWin: 21, pointsToWinLastGame: 15 };
  const one28 = { bestOf: 1, pointsToWin: 28, pointsToWinLastGame: null };

  it("uses the event's rules when the stage has none", () => {
    expect(rulesFor(null, event, at("losers", 0))).toEqual(event);
  });

  it("plays the losers bracket its own way", () => {
    const format: MatchFormat = { ...to21, losers: to28 };
    expect(rulesFor(format, event, at("winners", 0))).toEqual(best3);
    expect(rulesFor(format, event, at("losers", 2))).toEqual(one28);
    expect(rulesFor({ ...to21 }, event, at("losers", 2))).toEqual(best3);
  });

  it("changes from a round on, until a later change", () => {
    const format: MatchFormat = { ...to28, rounds: [{ ...at("winners", 0), sets: 5, pointsToWin: 25 }, { ...at("winners", 1), ...to21 }] };
    expect(rulesFor(format, event, at("winners", 2))).toEqual(one28);
    expect(rulesFor(format, event, at("winners", 1))).toEqual(best3);
    expect(rulesFor(format, event, at("winners", 0))).toEqual({ bestOf: 5, pointsToWin: 25, pointsToWinLastGame: null });
    // The other side doesn't follow.
    expect(rulesFor(format, event, at("losers", 0))).toEqual(one28);
  });

  it("plays pool matches to the stage's format", () => {
    expect(rulesFor({ sets: 2, pointsToWin: 21 }, event, null)).toEqual({ bestOf: 2, pointsToWin: 21, pointsToWinLastGame: null });
  });
});
