import { describe, expect, it } from "vitest";
import type { ScoringRules } from "../matchRules";
import { readSets, scoreText } from "../scoreSheet";

const best3: ScoringRules = { bestOf: 3, pointsToWin: 21, pointsToWinLastGame: 15 };
const two: ScoringRules = { bestOf: 2, pointsToWin: 21, pointsToWinLastGame: null };
const said = (typed: [string, string][], rules = best3) => {
  const read = readSets(typed, rules);
  return "problem" in read ? read.problem : scoreText(["Aces", "Digs"], read);
};

describe("a score as it is typed", () => {
  it.each<[string, [string, string][], string]>([
    ["nothing", [["", ""], ["", ""], ["", ""]], "No score yet"],
    ["one set", [["21", "15"], ["", ""]], "Set 2 is still to finish"],
    ["a set being played", [["21", "15"], ["4", "7"]], "Set 2 is still to finish"],
    ["a win in two", [["21", "15"], ["21", "19"], ["", ""]], "Aces won 2–0"],
    ["a win in three, the last to 15", [["21", "15"], ["19", "21"], ["10", "15"]], "Digs won 2–1"],
    ["a long set", [["25", "23"], ["", ""]], "Set 2 is still to finish"],
    ["one side", [["21", ""]], "Set 1 needs a score for both teams."],
    ["words", [["21", "x"]], "Use whole numbers for set 1."],
    ["a decimal", [["21", "1.5"]], "Use whole numbers for set 1."],
    ["a gap", [["", ""], ["21", "15"]], "Set 1 has no score yet."],
    ["a set after an unfinished one", [["20", "15"], ["21", "15"]], "Set 1 isn’t finished, so set 2 should be empty."],
    ["a set after the match was won", [["21", "15"], ["21", "15"], ["15", "3"]], "The match was decided in set 2, so set 3 should be empty."],
    ["a set that went on too long", [["28", "12"]], "Set 1 is to 21, so it ends there or once a team leads by two."],
  ])("says what %s comes to", (_name, typed, words) => expect(said(typed)).toBe(words));

  it("can end two sets level", () => {
    expect(said([["21", "15"], ["15", "21"]], two)).toBe("Aces and Digs drew 1–1");
    expect(said([["21", "15"], ["21", "15"]], two)).toBe("Aces won 2–0");
  });
});
