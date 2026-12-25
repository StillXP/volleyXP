// What a match card shows and says, on web and React Native (decision record
// 0084). English for now, with the other words VolleyXP says, so translation is
// one place, as Squilp's words are (0053).

export const matchStatuses = ['upcoming', 'live', 'completed'] as const;
export type MatchStatus = (typeof matchStatuses)[number];

export const matchStatusText: Record<MatchStatus, string> = {
  upcoming: 'Upcoming',
  live: 'Live',
  completed: 'Completed',
};

/** One side of a match, ready to draw. */
export interface MatchSide {
  /** The team's name, or where it comes from, such as "Winner of Quarterfinal - W20". */
  name: string;
  seed?: number;
  teamId?: string;
  /** True when name says where the team comes from, not who it is. */
  placeholder: boolean;
  setScores?: number[];
  totalSets?: number;
  /** True when this side won a completed match. */
  winner: boolean;
}

/** Where a match's winner or loser goes next. */
export interface MatchPath {
  /** A match title, such as "Quarterfinal - W20", or a place, such as "9th". */
  destination: string;
  /** The match it goes to, when it goes to one. */
  matchId?: string;
  /** True when the team is out: it finishes in the place named. */
  eliminated: boolean;
}

/** The props MatchCard has on every platform. */
export interface MatchCardProps {
  /**
   * The event and round above the teams, such as "Men's · Winners semifinal", for lists that mix them. Left out with scoreOnly or centered: a match's details and a bracket name the round themselves.
   */
  title?: string;
  /** The short id shown at its side, such as "W12". */
  shortId?: string;
  status: MatchStatus;
  team1: MatchSide;
  team2: MatchSide;
  /** The court or venue. */
  location?: string;
  /** When it starts, as the app formats it, such as "12:00 PM". */
  startTime?: string;
  /** The team whose rows are highlighted, as VolleyXP does for the team under the pointer. */
  highlightedTeamId?: string;
  /**
   * Draws only the two teams, without the short id, status, court or time, as a match's details show it.
   * @default false
   */
  scoreOnly?: boolean;
  /**
   * Leaves room above the teams as tall as the status line under them, so the teams sit in the middle of the card, where a bracket's lines meet it.
   * @default false
   */
  centered?: boolean;
}

export const matchWords = {
  versus: 'against',
  tbd: 'To be decided',
  winnerOf: 'Winner of',
  loserOf: 'Loser of',
  won: 'won',
  sets: 'sets',
  winnerAdvances: 'Winner advances to',
  winnerPlaces: 'Winner places',
  loserAdvances: 'Loser advances to',
  loserPlaces: 'Loser places',
  advanceTo: 'advance to',
  place: 'place',
  bracketPaths: 'Bracket paths',
  view: 'View',
  watchLive: 'Watch live',
  watchReplay: 'Watch replay',
  videoUnavailable: 'Video unavailable',
  share: 'Share',
  linkCopied: 'Link copied',
  close: 'Close',
  details: 'Match details',
  previousRound: 'Previous round',
  nextRound: 'Next round',
  bracket: 'Bracket',
  winners: 'Winners bracket',
  losers: 'Losers bracket',
  grandFinal: 'Grand final',
} as const;

/** What a screen reader says for a match: its title, the teams and how it stands. */
export function describeMatch(title: string, { status, team1, team2, location, startTime }: MatchCardProps): string {
  const parts = [`${title}: ${team1.name} ${matchWords.versus} ${team2.name}`, matchStatusText[status]];
  if (status !== 'upcoming' && team1.totalSets !== undefined && team2.totalSets !== undefined) {
    parts.push(`${team1.totalSets} to ${team2.totalSets} in ${matchWords.sets}`);
  }
  const winner = team1.winner ? team1 : team2.winner ? team2 : undefined;
  if (status === 'completed' && winner) parts.push(`${matchWords.won} by ${winner.name}`);
  if (status !== 'completed' && location) parts.push(location);
  if (status === 'upcoming' && startTime) parts.push(startTime);
  return parts.join(', ');
}

/** How a path reads: green once the match is won, red for the loser, gray before. */
export type PathTone = 'win' | 'loss' | 'neutral';

/**
 * What a match's details say about where its teams go, as VolleyXP wrote it:
 * "Winner advances to", or, once the match is over, "Lopez/Reyes advance to";
 * "places" when there is no next match.
 */
export function matchPaths({ status, team1, team2, winnerPath, loserPath }: Pick<MatchCardProps, 'status' | 'team1' | 'team2'> & { winnerPath: MatchPath; loserPath: MatchPath }) {
  const done = status === 'completed' && (team1.winner || team2.winner);
  const winner = done ? (team1.winner ? team1 : team2) : undefined;
  const loser = done ? (team1.winner ? team2 : team1) : undefined;
  const label = (team: MatchSide | undefined, path: MatchPath, advances: string, places: string) =>
    team ? `${team.name} ${path.eliminated ? matchWords.place : matchWords.advanceTo}` : path.eliminated ? places : advances;
  return {
    winner: { label: label(winner, winnerPath, matchWords.winnerAdvances, matchWords.winnerPlaces), tone: (done ? 'win' : 'neutral') as PathTone, path: winnerPath },
    loser: { label: label(loser, loserPath, matchWords.loserAdvances, matchWords.loserPlaces), tone: (done ? 'loss' : 'neutral') as PathTone, path: loserPath },
  };
}

/** What the video button says. */
export function videoText(status: MatchStatus, videoUrl: string | undefined): string {
  if (!videoUrl) return matchWords.videoUnavailable;
  return status === 'live' ? matchWords.watchLive : matchWords.watchReplay;
}

/** 1st, 2nd, 3rd, 9th, 11th... */
export function ordinal(n: number): string {
  const v = n % 100;
  const suffix = v >= 11 && v <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th';
  return `${n}${suffix}`;
}
