import { describe, expect, it } from "vitest";
import { matchLine, scoringOrder, sheetMatch } from "../poolSheet";
import type { StageMatch } from "../stageView";

const set = (gameNumber: number, team1Score: number, team2Score: number, winnerId: string | null) => ({ gameNumber, team1Score, team2Score, winnerId });
const match = (change: object) => ({
  id: "m", poolId: "p", bracketKey: null, bracketPosition: 0, team1Id: "a", team2Id: "b", team1: { id: "a", name: "Aces" }, team2: { id: "b", name: "Blocks" },
  status: "SCHEDULED", winnerId: null, games: [], court: null, scheduledTime: null, nextLoserMatchId: null, rules: { bestOf: 2, pointsToWin: 21, pointsToWinLastGame: 21 }, ...change,
}) as unknown as StageMatch;

const live = match({ status: "IN_PROGRESS", court: { name: "Court 1" }, games: [set(1, 21, 15, "a"), set(2, 14, 11, null)] });
const won = match({ status: "COMPLETED", winnerId: "b", games: [set(1, 15, 21, "b"), set(2, 18, 21, "b")] });

describe("a match on the pool sheet", () => {
  it("shows the set being played, not an unfinished set as won", () => {
    expect(sheetMatch(live)).toMatchObject({ status: "live", sets: [[14, 11]] });
    expect(sheetMatch(won)).toMatchObject({ status: "completed", sets: [[15, 21], [18, 21]] });
  });

  it("names the winner of a forfeit", () => {
    expect(sheetMatch(match({ status: "COMPLETED", winnerId: "a" }))).toMatchObject({ forfeitWinnerId: "a" });
    expect(sheetMatch(won)).not.toHaveProperty("forfeitWinnerId");
  });
});

describe("a match in the phone's list", () => {
  it("says how it stands", () => {
    expect(matchLine(live)).toBe("Live · 21–15, 14–11 · Court 1");
    expect(matchLine(won)).toBe("Blocks won 2–0 · 15–21, 18–21");
    expect(matchLine(match({ status: "COMPLETED", games: [set(1, 21, 15, "a"), set(2, 18, 21, "b")] }))).toBe("Aces and Blocks drew 1–1 · 21–15, 18–21");
    expect(matchLine(match({ status: "COMPLETED", winnerId: "a", games: [set(1, 5, 9, null)] }))).toBe("Aces won by forfeit · 5–9");
    expect(matchLine(match({}))).toBe("Upcoming");
    expect(matchLine(match({ court: { name: "Court 2" } }))).toBe("Court 2");
  });

  it("puts live matches first, then those to come, then finished ones", () => {
    const next = match({ id: "next" });
    expect(scoringOrder([won, next, live])).toEqual([live, next, won]);
  });
});
