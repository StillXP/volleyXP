import {
  buildGrandFinalMatch,
  generateBracket,
  generateLBRounds,
  getWBRoundDisplayName,
  isByeMatch,
  type BracketMatchData,
  type BracketTeam,
  type InternalMatch,
  type InternalRound,
  type InternalSlot,
} from './bracket-model.js';
import { describeMatch, matchWords, ordinal, type MatchCardProps, type MatchPath, type MatchSide } from './match.js';

export const bracketFormats = ['single', 'double'] as const;
export type BracketFormat = (typeof bracketFormats)[number];

/** The props Bracket has on every platform (decision record 0084). */
export interface BracketProps {
  /** The teams, with their seeds. The bracket's size comes from how many there are. */
  teams: BracketTeam[];
  /** Results and schedule, by match id: "r1-m1", "lb-r1-m1" or "gf-m1". */
  matches?: BracketMatchData[];
  /**
   * Single or double elimination.
   * @default single
   */
  format?: BracketFormat;
  /**
   * The bracket's name for screen readers.
   * @default Bracket
   */
  label?: string;
  /** A line under each round's name, such as how its matches are played, by the id of its first match. */
  roundNote?: (matchId: string) => string | undefined;
}

export const bracketSections = ['main', 'winners', 'losers'] as const;
export type BracketSection = (typeof bracketSections)[number];

/** A match, ready to draw and to describe. */
export interface BracketMatch extends MatchCardProps {
  matchId: string;
  shortId: string;
  /** The round and short id, such as "Round of 16 - W12". */
  title: string;
  roundKey: string;
  /** The part of the bracket it is in, such as "Winners bracket". */
  section: string;
  winnerPath: MatchPath;
  loserPath: MatchPath;
  /** Matches whose teams play here, winners' first. */
  feeders: string[];
  /** Its depth in the tree, counted from the final: the final is 1. */
  level: number;
  /** Its place among the matches of its round, from 1. */
  position: number;
  /** How many matches its round has. */
  roundSize: number;
  videoUrl?: string;
  /** What a screen reader says for it. */
  description: string;
}

/** A round: a column of slots, where null keeps the place of a bye. */
export interface BracketRound {
  key: string;
  name: string;
  section: BracketSection;
  slots: (string | null)[];
  /** How its winners reach the next round of its section: two by two, one to one, or not at all. */
  joins: 'pairs' | 'straight' | 'none';
}

export interface BracketView {
  sections: { section: BracketSection; name: string; rounds: BracketRound[] }[];
  /** Every round, in reading order. */
  rounds: BracketRound[];
  matches: Record<string, BracketMatch>;
  /** The matches each team has won, by team id, for highlighting its path. */
  wins: Record<string, string[]>;
}

// The match a winner moves on to, from the id pattern, so it holds once results
// are in. Ported from VolleyXP's Bracket.
function winnerNextId(matchId: string, wbRounds: number, lbRounds: number): string | undefined {
  const wb = matchId.match(/^r(\d+)-m(\d+)$/);
  if (wb) {
    const r = Number(wb[1]);
    const m = Number(wb[2]);
    if (r < wbRounds) return `r${r + 1}-m${Math.ceil(m / 2)}`;
    return lbRounds > 0 ? 'gf-m1' : undefined;
  }
  const lb = matchId.match(/^lb-r(\d+)-m(\d+)$/);
  if (lb) {
    const r = Number(lb[1]);
    const m = Number(lb[2]);
    if (r < lbRounds) return Math.floor((r - 1) / 2) === Math.floor(r / 2) ? `lb-r${r + 1}-m${m}` : `lb-r${r + 1}-m${Math.ceil(m / 2)}`;
    return 'gf-m1';
  }
  return undefined;
}

// The losers bracket match a winners bracket loser drops to.
function loserNext(matchId: string, lbRounds: InternalRound[]): InternalMatch | undefined {
  const wb = matchId.match(/^r(\d+)-m(\d+)$/);
  if (!wb) return undefined;
  const r = Number(wb[1]);
  const m = Number(wb[2]);
  if (r === 1) return lbRounds[0]?.matches[Math.ceil(m / 2) - 1];
  return lbRounds[2 * r - 3]?.matches[m - 1];
}

// The best place a team knocked out in a losers round can finish.
function losersPlace(round: number, totalRounds: number, wbRounds: number): number {
  const size = 2 ** wbRounds;
  let above = 0;
  for (let r = round + 1; r <= totalRounds; r += 1) above += size / 2 ** (Math.floor((r - 1) / 2) + 2);
  return above + 3;
}

/** Builds what Bracket draws, the same on web and React Native. */
export function bracketView(teams: BracketTeam[], data: BracketMatchData[] = [], format: BracketFormat = 'single'): BracketView {
  const double = format === 'double';
  const wb = generateBracket(teams, data, double);
  const lb = double ? generateLBRounds(wb, new Map(data.map((entry) => [entry.matchId, entry])), teams) : [];
  const resultMap = new Map(data.map((entry) => [entry.matchId, entry]));
  const gf = double && lb.length > 0 ? buildGrandFinalMatch(wb, lb, resultMap, teams) : undefined;
  const all = [...wb.flatMap((round) => round.matches), ...lb.flatMap((round) => round.matches), ...(gf ? [gf] : [])];
  const titles = new Map(all.map((match) => [match.matchId, match.title]));
  const byId = new Map(all.map((match) => [match.matchId, match]));

  const side = (slot: InternalSlot, winnerId: string | undefined, score: BracketMatchData['team1Score']): MatchSide => {
    if (slot.team && slot.team !== 'bye') {
      return {
        name: slot.team.name,
        seed: slot.team.seed,
        teamId: slot.team.id,
        placeholder: false,
        ...(score?.setScores && { setScores: score.setScores }),
        ...(score?.totalSets !== undefined && { totalSets: score.totalSets }),
        winner: winnerId === slot.team.id,
      };
    }
    if (slot.fromMatchId) {
      // A bye is never played, so the team comes from wherever its one real side does.
      const source = byId.get(slot.fromMatchId);
      if (source && isByeMatch(source) && !slot.fromMatchIsLoser) return side(source.team1.team === 'bye' ? source.team2 : source.team1, winnerId, score);
      const from = titles.get(slot.fromMatchId) ?? slot.fromMatchId;
      return { name: `${slot.fromMatchIsLoser ? matchWords.loserOf : matchWords.winnerOf} ${from}`, placeholder: true, winner: false };
    }
    return { name: matchWords.tbd, placeholder: true, winner: false };
  };

  const rounds: BracketRound[] = [];
  const addRounds = (source: InternalRound[], section: BracketSection, name: (round: InternalRound) => string, prefix: string) => {
    source.forEach((round, index) => {
      const slots = round.matches.map((match) => (isByeMatch(match) ? null : match.matchId));
      if (slots.every((slot) => slot === null)) return;
      const next = source[index + 1];
      const joins = !next ? 'none' : next.matches.length === round.matches.length ? 'straight' : 'pairs';
      rounds.push({ key: `${prefix}${index + 1}`, name: name(round), section, slots, joins });
    });
  };
  addRounds(wb, double ? 'winners' : 'main', (round) => (double ? getWBRoundDisplayName(round.roundName, round.roundIndex) : round.roundName), 'r');
  addRounds(lb, 'losers', (round) => round.roundName, 'lb-r');
  // The grand final ends the winners' row, fed straight from the winners final, as in VolleyXP.
  if (gf) {
    const winnersFinal = rounds.filter((round) => round.section === 'winners').at(-1);
    if (winnersFinal) winnersFinal.joins = 'straight';
    rounds.push({ key: 'gf', name: matchWords.grandFinal, section: 'winners', slots: [gf.matchId], joins: 'none' });
  }

  const roundOf = new Map<string, BracketRound>();
  for (const round of rounds) for (const slot of round.slots) if (slot) roundOf.set(slot, round);

  const sectionName = (id: string) => (!double ? matchWords.bracket : id === 'gf-m1' ? matchWords.grandFinal : id.startsWith('lb-') ? matchWords.losers : matchWords.winners);
  const matches: Record<string, BracketMatch> = {};
  const wins: Record<string, string[]> = {};
  for (const match of all) {
    const round = roundOf.get(match.matchId);
    if (!round) continue;
    const result = resultMap.get(match.matchId);
    const status = result?.status ?? 'upcoming';
    const isLb = match.matchId.startsWith('lb-');
    const isGf = match.matchId === 'gf-m1';
    const nextId = isGf ? undefined : winnerNextId(match.matchId, wb.length, lb.length);
    const next = nextId ? byId.get(nextId) : undefined;
    const winnerPath: MatchPath = next ? { destination: next.title, matchId: next.matchId, eliminated: false } : { destination: ordinal(1), eliminated: true };
    let loserPath: MatchPath;
    if (isGf) loserPath = { destination: ordinal(2), eliminated: true };
    else if (double && !isLb) {
      const drop = loserNext(match.matchId, lb);
      loserPath = drop && !isByeMatch(drop) ? { destination: drop.title, matchId: drop.matchId, eliminated: false } : { destination: matchWords.losers, eliminated: false };
    } else if (isLb) {
      const r = Number(match.matchId.match(/^lb-r(\d+)-/)?.[1] ?? 1);
      loserPath = { destination: ordinal(losersPlace(r, lb.length, wb.length)), eliminated: true };
    } else {
      const r = Number(match.matchId.match(/^r(\d+)-/)?.[1] ?? wb.length);
      loserPath = { destination: ordinal(2 ** wb.length / 2 ** r + 1), eliminated: true };
    }
    const card: MatchCardProps = {
      shortId: match.shortId,
      status,
      team1: side(match.team1, result?.winnerId, result?.team1Score),
      team2: side(match.team2, result?.winnerId, result?.team2Score),
      ...(result?.location && { location: result.location }),
      ...(result?.startTime && { startTime: result.startTime }),
    };
    matches[match.matchId] = {
      ...card,
      matchId: match.matchId,
      shortId: match.shortId,
      title: match.title,
      roundKey: round.key,
      section: sectionName(match.matchId),
      winnerPath,
      loserPath,
      feeders: [],
      level: 1,
      position: round.slots.filter(Boolean).indexOf(match.matchId) + 1,
      roundSize: round.slots.filter(Boolean).length,
      ...(result?.videoUrl && { videoUrl: result.videoUrl }),
      description: describeMatch(match.title, card),
    };
    const winner = card.team1.winner ? card.team1 : card.team2.winner ? card.team2 : undefined;
    if (winner?.teamId) (wins[winner.teamId] ??= []).push(match.matchId);
  }

  // Feeders, winners first, then levels counted from the final.
  for (const match of Object.values(matches)) {
    const to = match.winnerPath.matchId;
    if (to && matches[to]) matches[to].feeders.push(match.matchId);
  }
  for (const match of Object.values(matches)) {
    const to = match.loserPath.matchId;
    if (to && matches[to]) matches[to].feeders.push(match.matchId);
  }
  const levelOf = (id: string, seen = new Set<string>()): number => {
    const next = matches[id]?.winnerPath.matchId;
    if (!next || !matches[next] || seen.has(next)) return 1;
    seen.add(next);
    return levelOf(next, seen) + 1;
  };
  for (const id of Object.keys(matches)) matches[id].level = levelOf(id);

  const names: Record<BracketSection, string> = { main: matchWords.bracket, winners: matchWords.winners, losers: matchWords.losers };
  const sections = bracketSections
    .map((section) => ({ section, name: names[section], rounds: rounds.filter((round) => round.section === section) }))
    .filter((entry) => entry.rounds.length > 0);
  return { sections, rounds, matches, wins };
}

export const bracketKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'] as const;
export type BracketKey = (typeof bracketKeys)[number];

/**
 * Where a key moves focus from a match (0084). The keys follow the drawing:
 * up and down within a round, right to the match its winner plays next, left
 * to the first match that feeds it, Home and End to the first and last match.
 */
export function bracketMove(view: BracketView, from: string, key: BracketKey): string | undefined {
  const order = view.rounds.flatMap((round) => round.slots.filter((slot): slot is string => slot !== null));
  const match = view.matches[from];
  if (!match) return order[0];
  if (key === 'Home') return order[0];
  if (key === 'End') return order[order.length - 1];
  if (key === 'ArrowRight') return match.winnerPath.matchId && view.matches[match.winnerPath.matchId] ? match.winnerPath.matchId : undefined;
  if (key === 'ArrowLeft') return match.feeders[0];
  const round = view.rounds.find((entry) => entry.key === match.roundKey);
  const inRound = round ? round.slots.filter((slot): slot is string => slot !== null) : [];
  const index = inRound.indexOf(from);
  return key === 'ArrowUp' ? inRound[index - 1] : inRound[index + 1];
}

/** The props MatchView has on every platform: a match's details, opened from the bracket (0088). */
export interface MatchViewProps {
  /** The match to show. */
  match: BracketMatch;
  /** Whether it is open. */
  open: boolean;
  /** Called when it closes: Close, Escape, a press outside it, or the back gesture. */
  onClose: () => void;
  /** Called with a match's id when View goes to the match a team plays next. Without it, View is not shown. */
  onNavigate?: (matchId: string) => void;
  /**
   * The link Share sends. Defaults to the page's address on the web; React Native shares nothing without it.
   */
  shareUrl?: string;
}
