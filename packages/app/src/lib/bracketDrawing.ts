import { buildGrandFinalMatch, generateBracket, generateLBRounds, isByeMatch, type InternalMatch, type InternalRound, type InternalSlot } from "@volleyxp/core";
import type { BracketPlace } from "./matchFormat";
import { roundName } from "./formatText";

/** A bracket ready to draw: where each round, match and line goes, on a grid with no unit. */
export interface BracketDrawing {
  width: number;
  height: number;
  rounds: { place: BracketPlace; name: string; x: number; y: number; matches: DrawnMatch[] }[];
  /** Paths from each match to the one its winner plays next. */
  lines: string[];
}

export interface DrawnMatch {
  /** The key it is stored under, such as "r1-m1". */
  key: string;
  shortId: string;
  x: number;
  y: number;
  /** A team's name, or who it will be. */
  sides: { label: string; known: boolean }[];
}

const GAP_X = 46;
const HEAD = 52; // over each side's matches, for the names of its rounds
const BETWEEN = 44; // from the winners bracket down to the losers bracket

export const matchHeight = 54;

/** How many rounds each side has, leaving out opening rounds that are all byes. */
export function bracketRounds(teams: number, double: boolean): { winners: number; losers: number } {
  if (teams < 2) return { winners: 0, losers: 0 };
  const names = Array.from({ length: teams }, (_, i) => ({ id: String(i), name: "", seed: i + 1 }));
  const winners = generateBracket(names, [], double);
  return { winners: winners.length, losers: double ? played(generateLBRounds(winners, new Map(), names)).length : 0 };
}
const played = (rounds: InternalRound[]) => {
  const first = rounds.findIndex((r) => r.matches.some((m) => !isByeMatch(m)));
  return first < 0 ? [] : rounds.slice(first);
};

/**
 * Lays out a bracket for teams in seed order. Winners, by match key, move teams on, so
 * later rounds show names instead of "Winner of W1" once they are known.
 */
export function drawBracket(names: string[], double: boolean, { winners = new Map(), width: cardWidth = 190, gap = 14 }: { winners?: Map<string, string>; width?: number; gap?: number } = {}): BracketDrawing {
  const teams = names.map((name, i) => ({ id: String(i), name, seed: i + 1 }));
  const idOf = new Map(teams.map((t) => [t.name, t.id]));
  const results = [...winners].map(([matchId, name]) => ({ matchId, status: "completed" as const, winnerId: idOf.get(name)! }));
  const byResult = new Map(results.map((r) => [r.matchId, r]));
  const upper = generateBracket(teams, results, double);
  const allLower = double ? generateLBRounds(upper, byResult, teams) : [];
  const lower = played(allLower);
  const final = double && lower.length > 0 ? buildGrandFinalMatch(upper, lower, byResult, teams) : null;

  const byId = new Map([...upper, ...allLower].flatMap((r) => r.matches).map((m) => [m.matchId, m]));
  // Who fills a side. Byes aren't matches, so look past them.
  const label = (slot: InternalSlot): string | null => {
    if (slot.team) return slot.team === "bye" ? null : slot.team.name;
    const from = slot.fromMatchId ? byId.get(slot.fromMatchId) : undefined;
    if (!from) return null;
    if (!isByeMatch(from)) return `${slot.fromMatchIsLoser ? "Loser" : "Winner"} of ${from.shortId}`;
    return slot.fromMatchIsLoser ? null : (label(from.team1) ?? label(from.team2));
  };

  const column = cardWidth + GAP_X;
  const step = matchHeight + gap;
  const counts = { winners: upper.length, losers: lower.length };
  const drawing: BracketDrawing = { width: 0, height: 0, rounds: [], lines: [] };
  const drawn = (m: InternalMatch, x: number, y: number): DrawnMatch => ({
    key: m.matchId,
    shortId: m.shortId,
    x,
    y,
    sides: [m.team1, m.team2].map((slot) => ({ label: label(slot) ?? "To be decided", known: !!slot.team && slot.team !== "bye" })),
  });
  const join = (from: number, y0: number, to: number, y1: number) => {
    const x0 = from * column + cardWidth;
    const x1 = to * column;
    const turn = x1 - GAP_X / 2;
    drawing.lines.push(`M${x0} ${y0 + matchHeight / 2}H${turn}V${y1 + matchHeight / 2}H${x1}`);
  };
  // One side of the bracket. A round with half the matches sits between its feeders, and
  // one with as many lines up with them. Returns where its last match is.
  const lane = (rounds: InternalRound[], top: number, side: BracketPlace["side"], after: number) => {
    let before: { matches: InternalMatch[]; ys: number[] } | null = null;
    rounds.forEach((round, c) => {
      const place = { side, roundsFromEnd: rounds.length - 1 - c + after };
      const halves: boolean = !!before && round.matches.length < before.matches.length;
      const ys: number[] = round.matches.map((_, i) => (!before ? top + HEAD + i * step : halves ? (before.ys[i * 2]! + before.ys[i * 2 + 1]!) / 2 : before.ys[i]!));
      const matches: DrawnMatch[] = [];
      round.matches.forEach((m, i) => {
        if (isByeMatch(m)) return;
        matches.push(drawn(m, c * column, ys[i]!));
        for (const j of before ? (halves ? [i * 2, i * 2 + 1] : [i]) : []) if (!isByeMatch(before!.matches[j]!)) join(c - 1, before!.ys[j]!, c, ys[i]!);
      });
      drawing.rounds.push({ place, name: roundName(double, place, counts), x: c * column, y: top, matches });
      before = { matches: round.matches, ys };
    });
    return (before as { ys: number[] } | null)?.ys[0] ?? 0;
  };

  if (upper.length === 0) return drawing;
  const upperEnd = lane(upper, 0, "winners", double ? 1 : 0);
  drawing.height = HEAD + upper[0]!.matches.length * step - gap;
  let columns = upper.length;
  if (final) {
    const lowerTop = drawing.height + BETWEEN;
    const lowerEnd = lane(lower, lowerTop, "losers", 0);
    columns = Math.max(upper.length, lower.length) + 1;
    drawing.height = lowerTop + HEAD + lower[0]!.matches.length * step - gap;
    const place = { side: "winners" as const, roundsFromEnd: 0 };
    drawing.rounds.push({ place, name: roundName(true, place, counts), x: (columns - 1) * column, y: 0, matches: [drawn(final, (columns - 1) * column, upperEnd)] });
    join(upper.length - 1, upperEnd, columns - 1, upperEnd);
    join(lower.length - 1, lowerEnd, columns - 1, upperEnd);
  }
  drawing.width = (columns - 1) * column + cardWidth;
  return drawing;
}
