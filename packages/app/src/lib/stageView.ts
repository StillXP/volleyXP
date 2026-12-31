import { bracketView, type MatchCardProps, type MatchSide } from "@volleyxp/core";
import { bracketRounds } from "./bracketDrawing";
import { toBracketView, type StoredMatch } from "./bracketView";
import { roundName } from "./formatText";
import { bracketPlace } from "./matchFormat";
import type { ScoringRules } from "./matchRules";
import { clockText } from "./venueTime";
import { bracketPlacings, isPools, type FlowMatch, type FlowStage } from "./stageFlow";

/** A match with everything the stage page shows and needs to score it. */
export interface StageMatch extends StoredMatch, Pick<FlowMatch, "poolId" | "team1Id" | "team2Id" | "nextLoserMatchId"> {
  id: string;
  rules: ScoringRules;
  /** When its first score was saved. */
  actualStartTime?: string | Date | null;
}

/** What a stage has once its teams are in. Empty before that. */
export interface StageData {
  pools: FlowStage["pools"];
  /** In the order they are played. */
  matches: StageMatch[];
}

/** Pools play their first matches together, then their second. A bracket plays a round at a time. */
export function playOrder<T extends { bracketKey: string | null; bracketPosition: number | null; poolId: string | null }>(matches: T[], poolIds: string[]): T[] {
  const keys = matches.map((m) => m.bracketKey);
  const pool = new Map(poolIds.map((id, i) => [id, i]));
  return matches
    .map((m) => ({ m, left: bracketPlace(m.bracketKey, keys)?.roundsFromEnd ?? 0, at: m.bracketPosition ?? 0, pool: pool.get(m.poolId ?? "") ?? 0 }))
    .sort((a, b) => b.left - a.left || a.at - b.at || a.pool - b.pool)
    .map(({ m }) => m);
}

/** "9:00 AM" on the venue's clock, or null while it has no time. */
export const startText = (m: Pick<StageMatch, "startMinute">) => (typeof m.startMinute === "number" ? clockText(m.startMinute) : null);

/** Earliest first. Matches without a time keep their order, after the ones that have one. */
export function byStartTime(matches: StageMatch[]): StageMatch[] {
  const at = (m: StageMatch) => (m.scheduledTime ? new Date(m.scheduledTime).getTime() : Number.MAX_VALUE);
  return [...matches].sort((a, b) => at(a) - at(b));
}

/** "Aces vs Blocks", as far as its teams are known. */
export const pairText = (m: Pick<StageMatch, "team1" | "team2">) => `${m.team1?.name ?? "To be decided"} vs ${m.team2?.name ?? "to be decided"}`;

/** Both teams are known and it hasn't been called off, so it can have a score. */
export const canScore = (m: StageMatch) => m.team1 !== null && m.team2 !== null && m.status !== "CANCELLED";

/** Every set played counts, but a forfeit was won without finishing them. */
export const wonByForfeit = (m: StageMatch) => {
  if (m.status !== "COMPLETED" || !m.winnerId) return false;
  return m.games.filter((g) => g.winnerId === m.winnerId).length < Math.floor(m.rules.bestOf / 2) + 1;
};

/** "Pool A" or "Losers final": what a match is called on its own. */
export function matchName(type: FlowStage["type"], match: Pick<StageMatch, "poolId" | "bracketKey">, { pools, matches }: StageData): string {
  if (match.poolId) return pools.find((p) => p.id === match.poolId)?.name ?? "Pool";
  const place = bracketPlace(match.bracketKey, matches.map((m) => m.bracketKey));
  const double = type === "DOUBLE_ELIM";
  // "Semifinals" names the round, and this is one match of it.
  return place ? roundName(double, place, bracketRounds(toBracketView(matches).teams.length, double)).replace(/finals$/, "final") : "Match";
}

/** Every match being played, and the next one to start. Without one that is ready, the next with a team in it. */
export function nowAndNext(matches: StageMatch[]): { now: StageMatch[]; next: StageMatch | null } {
  const waiting = byStartTime(matches.filter((m) => m.status === "SCHEDULED"));
  return {
    now: matches.filter((m) => m.status === "IN_PROGRESS"),
    next: waiting.find((m) => m.team1 && m.team2) ?? waiting.find((m) => m.team1 || m.team2) ?? null,
  };
}

/** A finished bracket's winner and runner-up. */
export function finalPlaces(type: FlowStage["type"], { matches }: StageData): [string, string] | null {
  const placed = isPools(type) ? null : bracketPlacings(matches);
  if (!placed || placed.length < 2) return null;
  const names = new Map(matches.flatMap((m) => [m.team1, m.team2]).flatMap((t) => (t ? [[t.id, t.name] as const] : [])));
  return [names.get(placed[0]!)!, names.get(placed[1]!)!];
}

/** Each match as a Match card draws it, by match id. */
export function matchCards(type: FlowStage["type"], { matches }: StageData): Map<string, MatchCardProps> {
  if (!isPools(type)) {
    const { teams, matchData } = toBracketView(matches);
    const drawn = bracketView(teams, matchData, type === "DOUBLE_ELIM" ? "double" : "single").matches;
    return new Map(matches.flatMap((m) => {
      const card = m.bracketKey ? drawn[m.bracketKey] : undefined;
      if (!card) return [];
      const { shortId, status, team1, team2, location, startTime } = card;
      return [[m.id, { shortId, status, team1, team2, ...(location && { location }), ...(startTime && { startTime }) }] as const];
    }));
  }
  const side = (m: StageMatch, team: StageMatch["team1"], own: "team1Score" | "team2Score"): MatchSide => ({
    name: team?.name ?? "To be decided",
    placeholder: !team,
    winner: !!team && m.winnerId === team.id,
    ...(team && m.games.length > 0 && { setScores: m.games.map((g) => g[own]), totalSets: m.games.filter((g) => g.winnerId === team.id).length }),
  });
  const status = { SCHEDULED: "upcoming", IN_PROGRESS: "live", COMPLETED: "completed", CANCELLED: "upcoming" } as const;
  return new Map(matches.map((m) => [m.id, {
    status: status[m.status], team1: side(m, m.team1, "team1Score"), team2: side(m, m.team2, "team2Score"), ...(m.court && { location: m.court.name }), ...(startText(m) && { startTime: startText(m)! }),
  }]));
}
