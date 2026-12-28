// A pool's standings: rank, team, record and set ratio, with the teams that
// reach the playoffs marked (decision record 0127), or where each goes next
// (0148). Built on Squilp's Data table; the order comes from the app, which
// knows the tournament's tiebreakers.
import { formatRank, formatRecord, formatSetRatio, type Formatted } from '@squilp/core';
import type { TeamDestination } from './destination.js';

export type { Formatted } from '@squilp/core';

/** One team's row in the standings. */
export interface StandingsTeam {
  teamId: string;
  name: string;
  /** The crest's address, for Team identity. */
  crest?: string;
  /** The team's page. */
  href?: string;
  wins: number;
  losses: number;
  /** Matches that ended level, where matches can. The record then has a third number. */
  draws?: number;
  setsWon: number;
  setsLost: number;
  /** The team's place. Without it, its place in the list, from 1. */
  rank?: number;
  /** Where the team goes next, once it is settled, shown beside its name in place of the Playoffs badge (0148). */
  destination?: TeamDestination;
}

/** The props StandingsTable has on every platform. */
export interface StandingsTableProps {
  /** The teams, in standing order. */
  teams: StandingsTeam[];
  /** Names the table, such as "Pool A standings". */
  caption: string;
  /**
   * Keeps the caption for screen readers only, when a heading above says the same.
   * @default false
   */
  hideCaption?: boolean;
  /** How many teams reach the playoffs. Those teams carry a Playoffs badge, and a note under the table says so. */
  advancing?: number;
  /** Keeps the teams whose names contain it, as Data table's query does. */
  query?: string;
  /** Called when a team is pressed, with its id. Without it, a team with href is a link. */
  onTeamPress?: (teamId: string) => void;
  /** Called in place of following a destination's href, with the team's id, for the app's own routing. A destination without href never presses. */
  onDestinationPress?: (teamId: string) => void;
}

export const standingsWords = {
  rank: 'Rank',
  team: 'Team',
  played: 'Played',
  record: 'Record',
  sets: 'Sets',
  setRatio: 'Set ratio',
  playoffs: 'Playoffs',
  advancing: (count: number) => `The top ${count === 1 ? 'team reaches' : `${count} teams reach`} the playoffs.`,
} as const;

/** A team's row, ready to draw: its rank, whether the rank is shared, and whether it reaches the playoffs. */
export interface StandingsRow extends StandingsTeam {
  rank: number;
  tied: boolean;
  played: number;
  /** Sets won over sets lost, for sorting: Infinity when no sets were lost, -1 before any set. */
  ratio: number;
  advances: boolean;
  /** The rank, record and set ratio as Squilp's formatting helpers write them, each with what a screen reader says (0053). */
  shown: { rank: Formatted; record: Formatted; setRatio: Formatted };
}

const record = ({ wins, losses, draws }: StandingsTeam): Formatted => {
  const { text, label } = formatRecord(wins, losses);
  return draws === undefined ? { text, label } : { text: `${text}–${draws}`, label: `${label}, ${draws} ${draws === 1 ? 'draw' : 'draws'}` };
};

/** Ranks the teams in the order given. A rank two teams share is tied; a team advances when its rank is within advancing. */
export function standingsRows(teams: readonly StandingsTeam[], advancing = 0): StandingsRow[] {
  const ranks = teams.map((team, index) => team.rank ?? index + 1);
  return teams.map((team, index) => {
    const rank = ranks[index]!;
    return {
      ...team,
      rank,
      tied: ranks.filter((other) => other === rank).length > 1,
      played: team.wins + team.losses + (team.draws ?? 0),
      ratio: team.setsLost === 0 ? (team.setsWon === 0 ? -1 : Infinity) : team.setsWon / team.setsLost,
      advances: rank <= advancing,
      shown: {
        rank: formatRank(rank, { tied: ranks.filter((other) => other === rank).length > 1 }),
        record: record(team),
        setRatio: formatSetRatio(team.setsWon, team.setsLost),
      },
    };
  });
}
