import { gameWinner, matchOutcome, targetFor, type MatchOutcome, type ScoringRules, type Side } from "./matchRules";

/** One set's points, first team first. */
export interface SetScore {
  team1Score: number;
  team2Score: number;
}

/** A match's score as an organizer saves it. */
export interface EnteredScore {
  sets: SetScore[];
  /** The team that won because the other one forfeited. */
  forfeitWinnerId: string | null;
}

export const decidedText = "The sets already decide this match, so it can’t be a forfeit.";

export interface JudgedScore {
  /** Who won each set, or null for one still being played. */
  sets: (Side | null)[];
  outcome: MatchOutcome;
}

/** Works out what a match's sets come to, or why they can't be its score. */
export function judgeSets(sets: SetScore[], rules: ScoringRules): JudgedScore | { problem: string } {
  if (sets.length > rules.bestOf) return { problem: `This match has ${rules.bestOf} ${rules.bestOf === 1 ? "set" : "sets"} at most.` };
  const winners: (Side | null)[] = [];
  for (const [i, { team1Score, team2Score }] of sets.entries()) {
    const target = targetFor(i + 1, rules);
    if (matchOutcome(sets.slice(0, i).map((s, n) => ({ ...s, gameNumber: n + 1 })), rules).winner) return { problem: `The match was decided in set ${i}, so set ${i + 1} should be empty.` };
    if (i > 0 && winners[i - 1] === null) return { problem: `Set ${i} isn’t finished, so set ${i + 1} should be empty.` };
    if (Math.max(team1Score, team2Score) > target && Math.abs(team1Score - team2Score) > 2) return { problem: `Set ${i + 1} is to ${target}, so it ends there or once a team leads by two.` };
    winners.push(gameWinner(team1Score, team2Score, target));
  }
  return { sets: winners, outcome: matchOutcome(sets.map((s, i) => ({ ...s, gameNumber: i + 1 })), rules) };
}

/** Reads the sets as typed, a pair for each. Empty ones at the end are sets not played. */
export function readSets(typed: [string, string][], rules: ScoringRules): (JudgedScore & { scores: SetScore[] }) | { problem: string } {
  const scores: SetScore[] = [];
  for (const [i, pair] of typed.entries()) {
    const [a, b] = pair.map((v) => v.trim()) as [string, string];
    if (!a && !b) continue;
    if (!a || !b) return { problem: `Set ${i + 1} needs a score for both teams.` };
    if (![a, b].every((v) => /^\d{1,3}$/.test(v))) return { problem: `Use whole numbers for set ${i + 1}.` };
    if (scores.length < i) return { problem: `Set ${scores.length + 1} has no score yet.` };
    scores.push({ team1Score: Number(a), team2Score: Number(b) });
  }
  const judged = judgeSets(scores, rules);
  return "problem" in judged ? judged : { ...judged, scores };
}

/** "Sand Dollars won 2–1", "Set 2 is still to finish" */
export function scoreText(names: [string, string], { sets, outcome }: JudgedScore) {
  const { winner, wins, drawn } = outcome;
  if (sets.length === 0) return "No score yet";
  if (winner) return `${names[winner - 1]} won ${wins[winner]}–${wins[winner === 1 ? 2 : 1]}`;
  if (drawn) return `${names.join(" and ")} drew ${wins[1]}–${wins[2]}`;
  return `Set ${wins[1] + wins[2] + 1} is still to finish`;
}
