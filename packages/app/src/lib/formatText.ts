import type { StageFormat } from "./eventFormat";
import { rulesFor, type BracketPlace, type MatchFormat, type SetFormat } from "./matchFormat";
import type { ScoringRules } from "./matchRules";
import type { StagePlan } from "./formatPlan";
import { isPools } from "./stageFlow";

export const stageTypeNames: Record<StageFormat["type"], string> = {
  POOL_PLAY: "Round robin",
  ROUND_ROBIN: "Round robin",
  SINGLE_ELIM: "Single elimination",
  DOUBLE_ELIM: "Double elimination",
};

/** "1 set to 28", "2 sets to 21" or "Best of 3 to 21" */
export const setsText = (f: Pick<SetFormat, "sets" | "pointsToWin"> | { bestOf: number; pointsToWin: number }) => {
  const sets = "sets" in f ? f.sets : f.bestOf;
  return `${sets === 1 ? "1 set" : sets === 2 ? "2 sets" : `Best of ${sets}`} to ${f.pointsToWin}`;
};

/** A stage's usual match format, or the event's when it has none of its own. */
export const stageSetsText = (format: MatchFormat | null, event: ScoringRules) => setsText(rulesFor(format, event, null));

/** The name of a round, counted from the end of its side: "Semifinals", "Winners final", "Losers round 2". */
export function roundName(double: boolean, { side, roundsFromEnd }: BracketPlace, rounds: { winners: number; losers: number }) {
  if (side === "losers") {
    if (roundsFromEnd === 0) return "Losers final";
    if (roundsFromEnd === 1) return "Losers semifinal";
    if (roundsFromEnd === 2 && rounds.losers > 4) return "Losers quarterfinal";
    return `Losers round ${Math.max(1, rounds.losers - roundsFromEnd)}`;
  }
  if (double && roundsFromEnd === 0) return "Grand final";
  const back = double ? roundsFromEnd - 1 : roundsFromEnd;
  const name = ["Final", "Semifinals", "Quarterfinals"][back];
  if (double) return `Winners ${name ? name.toLowerCase() : `round ${Math.max(1, rounds.winners - back)}`}`;
  return name ?? `Round of ${2 ** (back + 1)}`;
}

/** "4 pools of 4" or "3 pools of 5 or 6" */
export function poolsText(pools: { teams: unknown[] }[]) {
  const sizes = pools.map((p) => p.teams.length);
  const [least, most] = [Math.min(...sizes), Math.max(...sizes)];
  return `${pools.length} ${pools.length === 1 ? "pool" : "pools"} of ${least === most ? least : `${least} or ${most}`}`;
}

/** What a stage's card says about how it is played, a label and a value to a line. */
export function stageRows(stage: StageFormat, plan: StagePlan, event: ScoringRules, rounds: { winners: number; losers: number }): [string, string][] {
  const rows: [string, string][] = [["Format", stageTypeNames[stage.type]]];
  if (isPools(stage.type)) rows.push(["Pools", plan.pools.length > 0 ? poolsText(plan.pools) : `Up to ${stage.poolSize} teams each`]);
  else rows.push(["Teams", String(plan.teams.length)]);
  rows.push(["Matches", stageSetsText(stage.matchFormat, event)]);
  const { losers, rounds: changes = [] } = stage.matchFormat ?? {};
  if (losers) rows.push(["Losers bracket", setsText(losers)]);
  if (changes.length === 1) {
    const [change] = changes as [(typeof changes)[number]];
    rows.push([roundName(stage.type === "DOUBLE_ELIM", change, rounds) + (change.roundsFromEnd === 0 ? "" : " on"), setsText(change)]);
  } else if (changes.length > 1) rows.push(["Round changes", String(changes.length)]);
  return rows;
}
