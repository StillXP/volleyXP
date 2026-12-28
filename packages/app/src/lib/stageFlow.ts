import { ordinal } from "@volleyxp/core";
import { bracketSeeds } from "./bracketSeeds";
import { bracketPlace } from "./matchFormat";
import { byPoolName, poolFinished, poolStandings, type StandingMatch, type StandingTeam } from "./poolStandings";

export interface FlowMatch extends StandingMatch {
  poolId: string | null;
  bracketKey: string | null;
  /** Set when the loser plays on, so null means out. */
  nextLoserMatchId: string | null;
}

/** A stage that sends teams on, as far as working out who goes where needs it. */
export interface FlowStage {
  id: string;
  name: string;
  type: "POOL_PLAY" | "ROUND_ROBIN" | "SINGLE_ELIM" | "DOUBLE_ELIM";
  pools: { id: string; name: string; teams: StandingTeam[] }[];
  matches: FlowMatch[];
  /** Its links to the stage being filled. */
  next: { place: number; andBelow: boolean }[];
}

export interface IncomingTeam {
  teamId: string;
  /** How it got here, such as "1st, Pool A" or "Winner, Gold bracket". */
  from: string;
  /** The pool it came from, so a new pool can keep old opponents apart. */
  group: string | null;
}

export const isPools = (type: FlowStage["type"]) => type === "POOL_PLAY" || type === "ROUND_ROBIN";

/**
 * A bracket's teams from the winner down, or null until its final is played. Teams that
 * went out in the same round are together, in seed order.
 */
export function bracketExits(matches: FlowMatch[]): string[][] | null {
  const keys = matches.map((m) => m.bracketKey);
  const exits = matches.map((match) => ({ match, place: bracketPlace(match.bracketKey, keys) }));
  const final = exits.find(({ place }) => place?.side === "winners" && place.roundsFromEnd === 0)?.match;
  if (!final || final.status !== "COMPLETED" || !final.winnerId) return null;
  const loser = (m: FlowMatch) => (m.winnerId === m.team1Id ? m.team2Id : m.team1Id);
  const seeds = bracketSeeds(matches) ?? [];
  const out = exits
    .filter(({ match }) => match !== final && match.winnerId && !match.nextLoserMatchId)
    .map(({ match, place }) => ({ id: loser(match)!, round: place?.roundsFromEnd ?? 0 }))
    .sort((a, b) => a.round - b.round || seeds.indexOf(a.id) - seeds.indexOf(b.id));
  const rounds = [...new Set(out.map((t) => t.round))];
  return [[final.winnerId], [loser(final)!], ...rounds.map((round) => out.filter((t) => t.round === round).map((t) => t.id))];
}

/** The same with no groups: every team in its own place. */
export const bracketPlacings = (matches: FlowMatch[]): string[] | null => bracketExits(matches)?.flat() ?? null;

/** Everyone a stage has finished with, best first, or null while it is still being played. */
function outcome(stage: FlowStage): (IncomingTeam & { place: number })[] | null {
  if (isPools(stage.type)) {
    const pools = [...stage.pools].sort(byPoolName).map((pool) => ({ ...pool, matches: stage.matches.filter((m) => m.poolId === pool.id) }));
    if (pools.length === 0 || !pools.every((p) => poolFinished(p.matches))) return null;
    return pools.flatMap((p) =>
      poolStandings(p.teams, p.matches).map((t) => ({ teamId: t.teamId, place: t.rank, from: `${ordinal(t.rank)}, ${p.name}`, group: p.id }))
    );
  }
  const placed = bracketPlacings(stage.matches);
  return placed?.map((teamId, i) => ({ teamId, place: i + 1, from: `${["Winner", "Runner-up"][i] ?? ordinal(i + 1)}, ${stage.name}`, group: null })) ?? null;
}

/**
 * The teams a stage gets from the stages that feed it, in the order they are seeded there:
 * every first place, then every second and so on, each in the order of the stages and
 * pools they come from. Nobody arrives until all of those stages are finished.
 */
export function incomingTeams(sources: FlowStage[]): { waitingFor: string[]; teams: IncomingTeam[] } {
  const done = sources.map((stage) => ({ stage, teams: outcome(stage) }));
  const waitingFor = done.filter((d) => !d.teams).map((d) => d.stage.name);
  if (waitingFor.length > 0) return { waitingFor, teams: [] };
  const teams = done
    .flatMap(({ stage, teams }) =>
      teams!.flatMap((team) => {
        const link = stage.next.find((l) => l.place === team.place || (l.andBelow && team.place > l.place));
        return link ? [{ ...team, order: link.place }] : [];
      })
    )
    .sort((a, b) => a.order - b.order);
  return { waitingFor, teams: teams.map(({ teamId, from, group }) => ({ teamId, from, group })) };
}
