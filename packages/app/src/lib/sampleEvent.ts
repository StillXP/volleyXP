import type { StoredMatch } from "./bracketView";
import { bracketPlace, rulesFor, type MatchFormat } from "./matchFormat";
import { matchOutcome, targetFor, type GameScore, type ScoringRules } from "./matchRules";
import { decidedText, judgeSets, type EnteredScore } from "./scoreSheet";
import { playOrder, type StageData } from "./stageView";
import { bracketPlacings, incomingTeams, isPools, type FlowMatch, type FlowStage, type IncomingTeam } from "./stageFlow";
import { poolFinished } from "./poolStandings";
import { moveToSeed } from "./seedOrder";
import type { StageFormat } from "./eventFormat";
import type { EditedFormat } from "./formatEdit";
import { setsText, stageTypeNames } from "./formatText";
import { stageProgress, type StageProgress } from "./stageProgress";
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
  format: SampleFormatId;
  /** The format as it is now, which people can change on the canvas. */
  plan: EditedFormat;
  /** The teams taking part, in seed order. */
  teams: string[];
  /** The teams waiting for a place, longest first. */
  waiting: string[];
  stages: SampleStage[];
}

const names = [
  "Net Gains", "Sand Sharks", "Block Party", "Dig Dug", "Set Point", "Beach Please", "Kiss My Ace", "High Tide",
  "Sets on the Beach", "Bump in the Night", "Spiked Punch", "Side Out", "Hot Sand", "Low Tide", "Pancake House", "Free Ball",
  "Late Hits", "Rain Delay", "Shank You",
];
const LIMIT = 16;
export const sampleRules: ScoringRules = { bestOf: 3, pointsToWin: 21, pointsToWinLastGame: 15 };
export const sampleTeams = names.map((name, i) => ({ id: `team-${i + 1}`, name, seed: i + 1 }));
const teamById = new Map(sampleTeams.map((t) => [t.id, t]));

const link = (place: number, to: string, andBelow = false) => ({ place, andBelow, to });
const best3 = { sets: 3 as const, pointsToWin: 21, pointsToWinLastGame: 15 };
const pools = { type: "POOL_PLAY" as const, day: 1, poolSize: 4, matchFormat: best3 };
const bracket = { day: 1, poolSize: null, next: [] };

/** Whole formats, each in the shape an event saves. The text says how a stage is played. */
export const sampleFormats = {
  brackets: {
    name: "Pools to Gold and Silver brackets",
    stages: [
      { ...pools, key: "pools", name: "Pools", next: [link(1, "gold"), link(2, "gold"), link(3, "silver"), link(4, "silver")] },
      { ...bracket, key: "gold", name: "Gold bracket", type: "DOUBLE_ELIM", matchFormat: { ...best3, losers: { sets: 1, pointsToWin: 28 } } },
      { ...bracket, key: "silver", name: "Silver bracket", type: "SINGLE_ELIM", matchFormat: { sets: 1, pointsToWin: 28, rounds: [{ side: "winners", roundsFromEnd: 1, ...best3 }] } },
    ],
    text: ["Best of 3 to 21, last set to 15", "Double elimination. Best of 3 to 21, losers bracket 1 set to 28", "Single elimination. 1 set to 28, best of 3 from the semifinals"],
  },
  twice: {
    name: "Two rounds of pools, then a bracket",
    stages: [
      { ...pools, key: "first", name: "Morning pools", next: [link(1, "second"), link(2, "second")] },
      { ...pools, key: "second", name: "Afternoon pools", next: [link(1, "final"), link(2, "final")] },
      { ...bracket, key: "final", name: "Championship", type: "SINGLE_ELIM", matchFormat: best3 },
    ],
    text: ["Best of 3 to 21, last set to 15", "Best of 3 to 21. Teams from the same morning pool are kept apart", "Single elimination. Best of 3 to 21"],
  },
  consolation: {
    name: "One bracket, then a consolation bracket",
    stages: [
      { ...bracket, key: "open", name: "Open bracket", type: "SINGLE_ELIM", matchFormat: best3, next: [link(3, "consolation", true)] },
      { ...bracket, key: "consolation", name: "Consolation bracket", type: "SINGLE_ELIM", matchFormat: { sets: 1, pointsToWin: 28 } },
    ],
    text: ["Single elimination. Best of 3 to 21", "Single elimination, for everyone but the finalists. 1 set to 28"],
  },
} satisfies Record<string, { name: string; stages: StageFormat[]; text: string[] }>;
export type SampleFormatId = keyof typeof sampleFormats;

const written = new Map<StageFormat, string>(Object.values(sampleFormats).flatMap((f) => f.stages.map((s, i) => [s, f.text[i]!] as const)));
const emptyStages = (stages: StageFormat[]): SampleStage[] =>
  stages.map((s) => ({
    id: s.key, name: s.name, type: s.type, ...(s.poolSize && { poolSize: s.poolSize }), format: s.matchFormat!, links: s.next, pools: [], matches: [],
    formatText: written.get(s) ?? `${stageTypeNames[s.type]}. ${setsText(s.matchFormat!)}`,
  }));
const planOf = (format: SampleFormatId): Pick<SampleEvent, "format" | "plan" | "stages"> => {
  const { stages } = sampleFormats[format];
  return { format, plan: { stages, courts: [] }, stages: emptyStages(stages) };
};

export function startSample(run = 1, format: SampleFormatId = "brackets"): SampleEvent {
  const ids = sampleTeams.map((t) => t.id);
  return { run, teams: ids.slice(0, LIMIT), waiting: ids.slice(LIMIT), ...planOf(format) };
}

/** The format, teams and seeds can change until the first stage has its matches. */
export const sampleLocked = (event: SampleEvent) => event.stages.some((s) => s.matches.length > 0);

export const setSampleFormat = (event: SampleEvent, format: SampleFormatId): SampleEvent => ({ ...event, ...planOf(format) });

/** Uses a format changed on the canvas. */
export const setSamplePlan = (event: SampleEvent, plan: EditedFormat): SampleEvent => ({ ...event, plan, stages: emptyStages(plan.stages) });

export const moveSampleSeed = (event: SampleEvent, teamId: string, seed: number): SampleEvent => ({ ...event, teams: moveToSeed(event.teams, teamId, seed) });

/** Takes a team out, and gives its place to the team that has waited longest, seeded last. */
export function removeSampleTeam(event: SampleEvent, teamId: string): SampleEvent {
  const teams = event.teams.filter((id) => id !== teamId);
  const room = LIMIT - teams.length;
  return { ...event, teams: [...teams, ...event.waiting.slice(0, room)], waiting: event.waiting.slice(room) };
}

export const sampleName = (teamId: string) => teamById.get(teamId)!.name;

const stageOf = (event: SampleEvent, id: string) => event.stages.find((s) => s.id === id)!;

/** Who a stage is about to get, as the server works it out. */
export function sampleIncoming(event: SampleEvent, id: string): { waitingFor: string[]; teams: (IncomingTeam & { name: string })[] } {
  const sources = event.stages
    .filter((s) => s.links.some((l) => l.to === id))
    .map((s) => ({ ...s, next: s.links.filter((l) => l.to === id) }));
  const { waitingFor, teams } =
    sources.length > 0
      ? incomingTeams(sources)
      : { waitingFor: [], teams: event.teams.map((teamId) => ({ teamId, from: "Registration", group: null })) };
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

const rulesOf = (stage: SampleStage, bracketKey: string | null) =>
  rulesFor(stage.format, sampleRules, bracketPlace(bracketKey, stage.matches.map((m) => m.bracketKey)));

/** Gives a match a whole score, and moves its teams on or takes them back. */
function setMatch(matches: Map<string, SampleMatch>, key: string, { sets, forfeitWinnerId }: EnteredScore, rules: ScoringRules): string | null {
  const judged = judgeSets(sets, rules);
  if ("problem" in judged) return judged.problem;
  const match = matches.get(key)!;
  const { team1Id, team2Id } = match;
  const team = (side: 1 | 2 | null) => (side === 1 ? team1Id : side === 2 ? team2Id : null);
  const { drawn } = judged.outcome;
  if (forfeitWinnerId && (judged.outcome.winner || drawn)) return decidedText;
  const winner = forfeitWinnerId ? (forfeitWinnerId === team1Id ? 1 : 2) : judged.outcome.winner;
  if (team(winner) !== match.winnerId) {
    const fed = [match.winnerTo, match.loserTo].flatMap((to) => (to ? [matches.get(to.key)!] : []));
    if (match.winnerId && fed.some((m) => m.status !== "SCHEDULED")) return "A match that depends on this result has already started, so it can't be changed";
    for (const [to, teamId] of [[match.winnerTo, team(winner)], [match.loserTo, team(winner && (winner === 1 ? 2 : 1))]] as const) {
      if (to) matches.set(to.key, { ...matches.get(to.key)!, [to.slot === 1 ? "team1Id" : "team2Id"]: teamId });
    }
  }
  matches.set(key, {
    ...match,
    status: winner || drawn ? "COMPLETED" : sets.length > 0 ? "IN_PROGRESS" : "SCHEDULED",
    winnerId: team(winner),
    games: sets.map((s, i) => ({ ...s, winnerId: team(judged.sets[i]!) })),
  });
  return null;
}

const withMatches = (event: SampleEvent, id: string, change: (stage: SampleStage) => Partial<SampleStage>): SampleEvent => ({
  ...event, stages: event.stages.map((s) => (s.id === id ? { ...s, ...change(s) } : s)),
});

/** Saves a score as a real event does, or says why it can't. */
export function setSampleScore(event: SampleEvent, id: string, key: string, score: EnteredScore): SampleEvent | { problem: string } {
  const stage = stageOf(event, id);
  const matches = new Map(stage.matches.map((m) => [m.key, m]));
  const moved = event.stages.find((s) => sampleFilled(s) && stage.links.some((l) => l.to === s.id));
  if (moved && matches.get(key)!.status === "COMPLETED") return { problem: `Teams have already moved on to ${moved.name}. Clear it before changing results here.` };
  const problem = setMatch(matches, key, score, rulesOf(stage, matches.get(key)!.bracketKey));
  return problem ? { problem } : withMatches(event, id, () => ({ matches: [...matches.values()] }));
}

/** Takes a stage's teams back out. */
export const clearSample = (event: SampleEvent, id: string) => withMatches(event, id, () => ({ pools: [], matches: [] }));

/** Changes a stage's name and courts, which leaves its matches as they are. */
export function setSampleDetails(event: SampleEvent, id: string, { name, courts }: { name: string; courts: EditedFormat["courts"] }): SampleEvent {
  const plan = { ...event.plan, courts, stages: event.plan.stages.map((s) => (s.key === id ? { ...s, name } : s)) };
  return { ...withMatches(event, id, () => ({ name })), plan };
}

/** The stage as its own page shows it. */
export function sampleStageData(stage: SampleStage): StageData {
  const stored = sampleBracketMatches(stage);
  const positions = new Map<string | null, number>();
  const matches = stage.matches.map(({ key, poolId, team1Id, team2Id, nextLoserMatchId, bracketKey }, i) => {
    const bracketPosition = positions.get(poolId) ?? 0;
    positions.set(poolId, bracketPosition + 1);
    return { ...stored[i]!, id: key, poolId, team1Id, team2Id, nextLoserMatchId, bracketPosition, rules: rulesOf(stage, bracketKey) };
  });
  return { pools: stage.pools, matches: playOrder(matches, stage.pools.map((p) => p.id)) };
}

/** Plays every match that is ready: one round of each pool, or of each side of a bracket. */
export function playSampleRound(event: SampleEvent, id: string): SampleEvent {
  const stage = stageOf(event, id);
  const matches = new Map(stage.matches.map((m) => [m.key, m]));
  const open = stage.matches.filter((m) => m.status !== "COMPLETED" && m.team1Id && m.team2Id);
  const busy = new Set<string>();
  // A pool lists its matches in the order of play, so take them until a team would play twice.
  const ready = open.filter((m) => {
    if (busy.has(m.team1Id!) || busy.has(m.team2Id!)) return false;
    busy.add(m.team1Id!).add(m.team2Id!);
    return true;
  });
  for (const { key, team1Id, team2Id, bracketKey, games: entered } of ready) {
    const rules = rulesOf(stage, bracketKey);
    // The better seed usually wins.
    const edge = 0.5 + (event.teams.indexOf(team2Id!) - event.teams.indexOf(team1Id!)) * 0.025;
    // Sets already entered stand, except one that was still being played.
    const games: GameScore[] = entered.filter((g) => g.winnerId).map((g, i) => ({ gameNumber: i + 1, team1Score: g.team1Score, team2Score: g.team2Score }));
    for (let done = matchOutcome(games, rules); !done.winner && !done.drawn; done = matchOutcome(games, rules)) {
      const gameNumber = games.length + 1;
      const roll = (what: string) => chance([event.run, id, key, gameNumber, what].join("|"));
      const target = targetFor(gameNumber, rules);
      const lost = Math.min(target - 2, Math.floor(target * (0.5 + roll("score") * 0.5)));
      games.push(roll("winner") < edge ? { gameNumber, team1Score: target, team2Score: lost } : { gameNumber, team1Score: lost, team2Score: target });
    }
    setMatch(matches, key, { sets: games.map(({ team1Score, team2Score }) => ({ team1Score, team2Score })), forfeitWinnerId: null }, rules);
  }
  return withMatches(event, id, () => ({ matches: [...matches.values()] }));
}

/** How far each stage has got, as the canvas shows it. */
export const sampleProgress = (event: SampleEvent): Record<string, StageProgress> =>
  Object.fromEntries(event.stages.filter(sampleFilled).map((s) => [s.id, stageProgress(s, sampleName)]));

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
