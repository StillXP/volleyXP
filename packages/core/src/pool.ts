// A pool sheet: every team's result against every other team in a pool, as
// on a paper pool sheet (decision record 0146). Each match shows twice, once
// from each team's side, so a team's whole record reads across its row. The
// result is said in words and shown by an icon, never by color alone.
import type { TeamDestination } from './destination.js';
import type { MatchStatus } from './match.js';

/** One team in the pool. */
export interface PoolSheetTeam {
  teamId: string;
  name: string;
  /** The team's seed in the pool. */
  seed?: number;
  /** Where the team goes once the pool is final, shown beside its name (0148). It shows only when every match has a result. */
  destination?: TeamDestination;
}

/** One match between two of the pool's teams. */
export interface PoolSheetMatch {
  matchId: string;
  team1Id: string;
  team2Id: string;
  status: MatchStatus;
  /** The points in each set played, the first team's first, such as [[21, 15], [18, 21]]. */
  sets?: [number, number][];
  /** The team that won by forfeit. */
  forfeitWinnerId?: string;
  /** When and where an upcoming match is played, such as "Court 2, 2:00 PM". */
  detail?: string;
}

/** How many teams a pool holds: Pool sheet is designed and tested for 2 to 8. */
export const poolSize = { min: 2, max: 8 } as const;

/** The props PoolSheet has on every platform. */
export interface PoolSheetProps {
  /** The pool's teams, in seed order. Rows and columns follow it. From poolSize.min to poolSize.max. */
  teams: PoolSheetTeam[];
  /** The pool's matches. A pair of teams without one shows as not scheduled. */
  matches: PoolSheetMatch[];
  /** Names the sheet, such as "Pool A sheet". */
  caption: string;
  /**
   * Keeps the caption for screen readers only, when a heading above says the same.
   * @default false
   */
  hideCaption?: boolean;
  /** Called when a match is pressed, with its id. Without it, the results are text. */
  onMatchPress?: (matchId: string) => void;
  /** Called in place of following a destination's href, with the team's id, for the app's own routing. A destination without href never presses. */
  onDestinationPress?: (teamId: string) => void;
}

/** What a cell says about the row team's match against the column team. */
export type PoolSheetOutcome = 'won' | 'lost' | 'drawn' | 'live' | 'upcoming' | 'unscheduled' | 'self';

/** One cell: the row team's match against one opponent. */
export interface PoolSheetCell {
  opponentId: string;
  matchId?: string;
  outcome: PoolSheetOutcome;
  /** What it shows: a score from the row team's side, such as "15–21" or "2–1", "Forfeit", "Live" or the match's detail. Empty for the team's own cell. */
  text: string;
  /** What a screen reader says, such as "Dig Deep lost to Sandstorm, 15 to 21". Empty for the team's own cell. */
  label: string;
}

/** A team's row, ready to draw. Its destination is left out until the pool is final. */
export interface PoolSheetRow extends PoolSheetTeam {
  cells: PoolSheetCell[];
}

export const poolSheetWords = {
  team: 'Team',
  seed: 'Seed',
  forfeit: 'Forfeit',
  live: 'Live',
  upcoming: 'Upcoming',
  final: 'Final',
  notScheduled: 'Not scheduled',
  won: (team: string, opponent: string) => `${team} won against ${opponent}`,
  lost: (team: string, opponent: string) => `${team} lost to ${opponent}`,
  drew: (team: string, opponent: string) => `${team} drew with ${opponent}`,
  against: (team: string, opponent: string) => `${team} against ${opponent}`,
  byForfeit: 'by forfeit',
  points: (mine: number, theirs: number) => `${mine} to ${theirs}`,
  sets: (mine: number, theirs: number) => `${mine} ${mine === 1 ? 'set' : 'sets'} to ${theirs}`,
} as const;

// A score from one side: the points of a one-set match, or else the sets won.
function score(sets: [number, number][], mine: 0 | 1) {
  const theirs = mine === 0 ? 1 : 0;
  if (sets.length === 1) {
    const set = sets[0]!;
    return { text: `${set[mine]}–${set[theirs]}`, said: poolSheetWords.points(set[mine], set[theirs]), mine: set[mine], theirs: set[theirs] };
  }
  const won = sets.filter((set) => set[mine] > set[theirs]).length;
  const lost = sets.filter((set) => set[theirs] > set[mine]).length;
  return { text: `${won}–${lost}`, said: poolSheetWords.sets(won, lost), mine: won, theirs: lost };
}

function cell(team: PoolSheetTeam, opponent: PoolSheetTeam, match: PoolSheetMatch | undefined): PoolSheetCell {
  const base = { opponentId: opponent.teamId, matchId: match?.matchId };
  if (!match) return { ...base, outcome: 'unscheduled', text: poolSheetWords.notScheduled, label: `${poolSheetWords.against(team.name, opponent.name)}, ${poolSheetWords.notScheduled.toLowerCase()}` };
  const side = match.team1Id === team.teamId ? 0 : 1;
  const sets = match.sets ?? [];
  if (match.status === 'upcoming') {
    const text = match.detail ?? poolSheetWords.upcoming;
    return { ...base, outcome: 'upcoming', text, label: `${poolSheetWords.against(team.name, opponent.name)}, ${poolSheetWords.upcoming.toLowerCase()}${match.detail ? `, ${match.detail}` : ''}` };
  }
  if (match.status === 'live') {
    const shown = sets.length ? score(sets, side) : undefined;
    return { ...base, outcome: 'live', text: shown ? `${poolSheetWords.live} ${shown.text}` : poolSheetWords.live, label: `${poolSheetWords.against(team.name, opponent.name)}, ${poolSheetWords.live.toLowerCase()}${shown ? `, ${shown.said}` : ''}` };
  }
  if (match.forfeitWinnerId) {
    const won = match.forfeitWinnerId === team.teamId;
    const said = won ? poolSheetWords.won(team.name, opponent.name) : poolSheetWords.lost(team.name, opponent.name);
    return { ...base, outcome: won ? 'won' : 'lost', text: poolSheetWords.forfeit, label: `${said} ${poolSheetWords.byForfeit}` };
  }
  const shown = score(sets, side);
  // Two sets that are both always played can end level.
  if (sets.length && shown.mine === shown.theirs) return { ...base, outcome: 'drawn', text: shown.text, label: `${poolSheetWords.drew(team.name, opponent.name)}, ${shown.said}` };
  if (!sets.length) {
    return { ...base, outcome: 'upcoming', text: poolSheetWords.final, label: `${poolSheetWords.against(team.name, opponent.name)}, ${poolSheetWords.final.toLowerCase()}` };
  }
  const won = shown.mine > shown.theirs;
  const said = won ? poolSheetWords.won(team.name, opponent.name) : poolSheetWords.lost(team.name, opponent.name);
  return { ...base, outcome: won ? 'won' : 'lost', text: shown.text, label: `${said}, ${shown.said}` };
}

/** Lays out the sheet: a row for each team, with a cell for each team in the same order, its own cell included. Destinations show once the pool is final. */
export function poolSheetRows(teams: readonly PoolSheetTeam[], matches: readonly PoolSheetMatch[]): PoolSheetRow[] {
  const between = (a: string, b: string) => matches.find((match) => (match.team1Id === a && match.team2Id === b) || (match.team1Id === b && match.team2Id === a));
  const rows: PoolSheetRow[] = teams.map((team) => ({
    ...team,
    cells: teams.map((opponent) =>
      opponent.teamId === team.teamId ? { opponentId: team.teamId, outcome: 'self', text: '', label: '' } : cell(team, opponent, between(team.teamId, opponent.teamId)),
    ),
  }));
  const final = poolSheetFinal(rows);
  return rows.map(({ destination, ...row }) => (final && destination ? { ...row, destination } : row));
}

/** Whether the pool is final: every match between its teams has a result. */
export function poolSheetFinal(rows: readonly PoolSheetRow[]): boolean {
  return rows.every((row) => row.cells.every((cell) => cell.outcome === 'self' || cell.outcome === 'won' || cell.outcome === 'lost' || cell.outcome === 'drawn'));
}
