import { bracketSeeds } from "./bracketSeeds";
import { bracketRounds } from "./bracketDrawing";
import { roundName } from "./formatText";
import { bracketPlace } from "./matchFormat";
import { byPoolName, poolStandings, type Standing } from "./poolStandings";
import { bracketPlacings, isPools, type FlowMatch, type FlowStage } from "./stageFlow";

/** How far a stage that has its teams has got, as the canvas shows it. */
export interface StageProgress {
  state: "live" | "finished";
  matches: number;
  played: number;
  /** Each pool's teams as they stand. */
  pools: { name: string; teams: Pick<Standing, "name" | "wins" | "losses" | "draws" | "setsWon" | "setsLost" | "pointsWon" | "pointsLost">[] }[];
  /** A bracket's teams in seed order, and its results by match key. */
  bracket: { teams: string[]; matches: Record<string, { live: boolean; winner: string | null; sets: [number, number][] }> } | null;
  winner: string | null;
  /** The match being played, or else the next one. */
  current: { title: string; live: boolean; teams: [string, string]; sets: [number, number][] } | null;
}

export type ProgressMatch = FlowMatch;

export function stageProgress(stage: Pick<FlowStage, "type" | "pools"> & { matches: ProgressMatch[] }, nameOf: (teamId: string) => string): StageProgress {
  const { matches } = stage;
  const over = (m: ProgressMatch) => m.status === "COMPLETED" || m.status === "CANCELLED";
  const played = matches.filter(over).length;
  const sets = (m: ProgressMatch) => m.games.map((g): [number, number] => [g.team1Score, g.team2Score]);
  const pools = isPools(stage.type)
    ? [...stage.pools].sort(byPoolName).map((p) => ({
        id: p.id,
        name: p.name,
        teams: poolStandings(p.teams, matches.filter((m) => m.poolId === p.id)).map(({ name, wins, losses, draws, setsWon, setsLost, pointsWon, pointsLost }) => ({ name, wins, losses, draws, setsWon, setsLost, pointsWon, pointsLost })),
      }))
    : [];
  const seeds = isPools(stage.type) ? null : bracketSeeds(matches);
  const winner = isPools(stage.type) ? null : (bracketPlacings(matches)?.[0] ?? null);

  const ready = matches.filter((m) => m.team1Id && m.team2Id);
  const now = ready.find((m) => m.status === "IN_PROGRESS") ?? ready.find((m) => m.status === "SCHEDULED");
  const title = (m: ProgressMatch) => {
    if (m.poolId) return pools.find((p) => p.id === m.poolId)?.name ?? "Pool";
    const double = stage.type === "DOUBLE_ELIM";
    const place = bracketPlace(m.bracketKey, matches.map((x) => x.bracketKey));
    // "Semifinals" names the round, and this is one match of it.
    return place ? roundName(double, place, bracketRounds(seeds?.length ?? 0, double)).replace(/finals$/, "final") : "Match";
  };
  return {
    state: matches.length > 0 && played === matches.length ? "finished" : "live",
    matches: matches.length,
    played,
    pools: pools.map(({ name, teams }) => ({ name, teams })),
    bracket: seeds && {
      teams: seeds.map(nameOf),
      matches: Object.fromEntries(
        matches.filter((m) => m.bracketKey && (m.status !== "SCHEDULED" || m.games.length > 0)).map((m) => [m.bracketKey, { live: m.status === "IN_PROGRESS", winner: m.winnerId && nameOf(m.winnerId), sets: sets(m) }])
      ),
    },
    winner: winner && nameOf(winner),
    current: now ? { title: title(now), live: now.status === "IN_PROGRESS", teams: [nameOf(now.team1Id!), nameOf(now.team2Id!)], sets: sets(now) } : null,
  };
}
