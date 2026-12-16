import type { BracketMatchData, BracketTeam } from '@volleyxp/core';

// Teams and results for the stories, like VolleyXP's bracket showcase.
const names = [
  'Lopez/Reyes', 'Okafor/Lind', 'Sato/Mendes', 'Novak/Haddad', 'Whitfield/Castillo', 'Ibarra/Kowal', 'Park/Osei', 'Fischer/Mbeki',
  'Larsen/Costa', 'Moreau/Tanaka', 'Silva/Brandt', 'Adeyemi/Lindqvist', 'Duarte/Petrov', 'Hughes/Varga', 'Kim/Ferreira', 'Quinn/Barros',
];

export const demoTeams = (count: number): BracketTeam[] => names.slice(0, count).map((name, index) => ({ id: `t${index + 1}`, name, seed: index + 1 }));

const won = (matchId: string, winnerId: string, sets: [number[], number[]], extra: Partial<BracketMatchData> = {}): BracketMatchData => ({
  matchId,
  status: 'completed',
  winnerId,
  team1Score: { setScores: sets[0], totalSets: sets[0].filter((score, index) => score > (sets[1][index] ?? 0)).length },
  team2Score: { setScores: sets[1], totalSets: sets[1].filter((score, index) => score > (sets[0][index] ?? 0)).length },
  ...extra,
});

// Eight teams: the quarterfinals played, one semifinal live, one upcoming.
export const demoMatches: BracketMatchData[] = [
  won('r1-m1', 't1', [[21, 21], [15, 18]]),
  won('r1-m2', 't5', [[17, 21, 12], [21, 18, 15]]),
  won('r1-m3', 't2', [[21, 21], [14, 19]]),
  won('r1-m4', 't6', [[21, 17, 13], [19, 21, 15]]),
  { matchId: 'r2-m1', status: 'live', location: 'Court 1', team1Score: { setScores: [21, 12], totalSets: 1 }, team2Score: { setScores: [18, 15], totalSets: 0 }, videoUrl: 'https://example.com/live' },
  { matchId: 'r2-m2', status: 'upcoming', location: 'Court 2', startTime: '2:00 PM' },
  { matchId: 'r3-m1', status: 'upcoming', location: 'Center court', startTime: '5:00 PM' },
];
