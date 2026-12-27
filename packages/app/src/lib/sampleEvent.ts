import type { StoredMatch } from "./bracketView";
import { bracketPlace, rulesFor, type MatchFormat } from "./matchFormat";
import { gameWinner, matchOutcome, targetFor, type GameScore } from "./matchRules";
import { bracketPlacings, incomingTeams, isPools, type FlowMatch, type FlowStage, type IncomingTeam } from "./stageFlow";
import { poolFinished } from "./poolStandings";
import { planBracket } from "../server/bracketPlan";
import { planPools, poolCount } from "../server/poolPlan";

// A made-up event for the preview page. It lives in the browser and saves nothing, but
// the pools, scores, standings and moving on all come from the code real events use.

type Slot = { key: string; slot: 1 | 2 };

export interface SampleMatch extends FlowMatch {
  key: string;
  winnerTo?: Slot;
  loserTo?: Slot;
}

export interface SampleStage {
  id: string;
  name: string;
  type: FlowStage["type"];
  poolSize?: number;
  format: MatchFormat;
  formatText: string;
  links: { place: number; andBelow: boolean; to: string }[];
  /** Empty until the stage is filled. */
  pools: FlowStage["pools"];
  matches: SampleMatch[];
}

export interface SampleEvent {
  /** Changes the made-up scores. */
  run: number;
  stages: SampleStage[];
}

const names = [
  "Net Gains", "Sand Sharks", "Block Party", "Dig Dug", "Set Point", "Beach Please", "Kiss My Ace", "High Tide",
  "Sets on the Beach", "Bump in the Night", "Spiked Punch", "Side Out", "Hot Sand", "Low Tide", "Pancake House", "Free Ball",
];
export const sampleTeams = names.map((name, i) => ({ id: `team-${i + 1}`, name, seed: i + 1 }));
const teamById = new Map(sampleTeams.map((t) => [t.id, t]));

const link = (place: number, to: string) => ({ place, andBelow: false, to });

export function startSample(run = 1): SampleEvent {
  const empty = { pools: [], matches: [] };
  const event: SampleEvent = {
    run,
    stages: [
      { id: "pools", name: "Pools", type: "POOL_PLAY", poolSize: 4, format: { sets: 3, pointsToWin: 21, pointsToWinLastGame: 15 }, formatText: "Best of 3 to 21, last set to 15", links: [link(1, "gold"), link(2, "gold"), link(3, "silver"), link(4, "silver")], ...empty },
      {
        id: "gold", name: "Gold bracket", type: "DOUBLE_ELIM", links: [], ...empty,
        format: { sets: 3, pointsToWin: 21, pointsToWinLastGame: 15, losers: { sets: 1, pointsToWin: 28 } },
        formatText: "Double elimination. Best of 3 to 21, losers bracket 1 set to 28",
      },
      {
        id: "silver", name: "Silver bracket", type: "SINGLE_ELIM", links: [], ...empty,
        format: { sets: 1, pointsToWin: 28, rounds: [{ side: "winners", roundsFromEnd: 1, sets: 3, pointsToWin: 21, pointsToWinLastGame: 15 }] },
        formatText: "Single elimination. 1 set to 28, best of 3 from the semifinals",
      },
    ],
  };
  return fillSample(event, "pools");
}

const stageOf = (event: SampleEvent, id: string) => event.stages.find((s) => s.id === id)!;

/** Who a stage is about to get, as the server works it out. */
export function sampleIncoming(event: SampleEvent, id: string): { waitingFor: string[]; teams: (IncomingTeam & { name: string })[] } {
  const sources = event.stages
    .filter((s) => s.links.some((l) => l.to === id))
    .map((s) => ({ ...s, next: s.links.filter((l) => l.to === id) }));
  const { waitingFor, teams } =
    sources.length > 0
      ? incomingTeams(sources)
      : { waitingFor: [], teams: sampleTeams.map((t) => ({ teamId: t.id, from: "Registration", group: null })) };
  return { waitingFor, teams: teams.map((t) => ({ ...t, name: teamById.get(t.teamId)!.name })) };
}

const blank = { winnerId: null, games: [], status: "SCHEDULED" as const };

export function fillSample(event: SampleEvent, id: string): SampleEvent {
  const stage = stageOf(event, id);
  const { teams } = sampleIncoming(event, id);
  const ids = teams.map((t) => t.teamId);
  let filled: SampleStage;
  if (isPools(stage.type)) {
    const plan = poolCount(ids.length, stage.poolSize!);
    if ("problem" in plan) return event;
    const pools = planPools(ids, plan.count, (teamId) => teams.find((t) => t.teamId === teamId)!.group);
    filled = {
      ...stage,
      pools: pools.map((p) => ({ id: p.name, name: p.name, teams: p.teamIds.map((teamId, i) => ({ teamId, name: teamById.get(teamId)!.name, seed: i + 1 })) })),
      matches: pools.flatMap((p) => p.matches.map((m, i) => ({ ...blank, ...m, key: `${p.name}-${i}`, poolId: p.name, bracketKey: null, nextLoserMatchId: null }))),
    };
  } else {
    const plan = planBracket(teams.map((t, i) => ({ id: t.teamId, name: t.name, seed: i + 1 })), stage.type === "DOUBLE_ELIM" ? "double" : "single");
    const slot = (to?: { matchKey: string; slot: 1 | 2 }) => to && { key: to.matchKey, slot: to.slot };
    filled = {
      ...stage,
      matches: plan.map((p) => ({
        ...blank, key: p.key, poolId: null, bracketKey: p.key,
        team1Id: p.team1.kind === "team" ? p.team1.teamId : null,
        team2Id: p.team2.kind === "team" ? p.team2.teamId : null,
        winnerTo: slot(p.winnerTo), loserTo: slot(p.loserTo), nextLoserMatchId: p.loserTo?.matchKey ?? null,
      })),
    };
  }
  return { ...event, stages: event.stages.map((s) => (s.id === id ? filled : s)) };
}

/** A steady "random" number from 0 to 1 for a piece of text. */
function chance(text: string) {
  let hash = 2166136261;
  for (const c of text) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

/** Plays every match that is ready: one round of each pool, or of each side of a bracket. */
export function playSampleRound(event: SampleEvent, id: string): SampleEvent {
  const stage = stageOf(event, id);
  const matches = new Map(stage.matches.map((m) => [m.key, { ...m }]));
  const keys = stage.matches.map((m) => m.bracketKey);
  const open = stage.matches.filter((m) => m.status === "SCHEDULED" && m.team1Id && m.team2Id);
  const busy = new Set<string>();
  // A pool lists its matches in the order of play, so take them until a team would play twice.
  const ready = open.filter((m) => {
    if (busy.has(m.team1Id!) || busy.has(m.team2Id!)) return false;
    busy.add(m.team1Id!).add(m.team2Id!);
    return true;
  });
  for (const { key, team1Id, team2Id, bracketKey } of ready) {
    const rules = rulesFor(stage.format, { bestOf: 3, pointsToWin: 25, pointsToWinLastGame: 15 }, bracketPlace(bracketKey, keys));
    // The better seed usually wins.
    const edge = 0.5 + (teamById.get(team2Id!)!.seed - teamById.get(team1Id!)!.seed) * 0.025;
    const games: GameScore[] = [];
    while (!matchOutcome(games, rules).winner) {
      const gameNumber = games.length + 1;
      const roll = (what: string) => chance([event.run, id, key, gameNumber, what].join("|"));
      const target = targetFor(gameNumber, rules);
      const lost = Math.min(target - 2, Math.floor(target * (0.5 + roll("score") * 0.5)));
      games.push(roll("winner") < edge ? { gameNumber, team1Score: target, team2Score: lost } : { gameNumber, team1Score: lost, team2Score: target });
    }
    const team = (side: 1 | 2 | null) => (side === 1 ? team1Id : side === 2 ? team2Id : null);
    const { winner } = matchOutcome(games, rules);
    const match = matches.get(key)!;
    match.status = "COMPLETED";
    match.winnerId = team(winner);
    match.games = games.map((g) => ({ ...g, winnerId: team(gameWinner(g.team1Score, g.team2Score, targetFor(g.gameNumber, rules))) }));
    for (const [to, teamId] of [[match.winnerTo, team(winner)], [match.loserTo, team(winner === 1 ? 2 : 1)]] as const) {
      if (to) matches.get(to.key)![to.slot === 1 ? "team1Id" : "team2Id"] = teamId;
    }
  }
  return { ...event, stages: event.stages.map((s) => (s.id === id ? { ...s, matches: [...matches.values()] } : s)) };
}

export const sampleFilled = (stage: SampleStage) => stage.matches.length > 0;
export const sampleFinished = (stage: SampleStage) =>
  isPools(stage.type) ? stage.pools.length > 0 && stage.pools.every((p) => poolFinished(stage.matches.filter((m) => m.poolId === p.id))) : bracketPlacings(stage.matches) !== null;

export function sampleWinner(stage: SampleStage): string | null {
  const placed = isPools(stage.type) ? null : bracketPlacings(stage.matches);
  return placed ? teamById.get(placed[0]!)!.name : null;
}

/** The stage's matches as the app stores them, for the bracket view. */
export function sampleBracketMatches(stage: SampleStage): StoredMatch[] {
  const team = (id: string | null) => (id ? teamById.get(id)! : null);
  return stage.matches.map((m) => ({
    bracketKey: m.bracketKey, status: m.status, winnerId: m.winnerId, scheduledTime: null, court: null,
    team1: team(m.team1Id), team2: team(m.team2Id),
    games: m.games.map((g, i) => ({ ...g, gameNumber: i + 1 })),
  }));
}
