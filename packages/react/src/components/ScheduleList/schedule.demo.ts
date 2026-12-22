import type { ScheduleMatch } from '@volleyxp/core';

// A weekend of matches at one venue, for stories and tests.
export const scheduleDemo: ScheduleMatch[] = [
  { matchId: 'm1', team1: 'Dig Deep', team2: 'Net Gains VC', start: '2026-03-14T15:00:00Z', court: 'Court 2', round: 'Pool A', status: 'completed', result: '2–0', href: '/matches/m1' },
  { matchId: 'm2', team1: 'Block Party', team2: 'Sandstorm', start: '2026-03-14T16:00:00Z', court: 'Court 10', round: 'Pool A', status: 'live', href: '/matches/m2' },
  { matchId: 'm3', team1: 'Sandstorm', team2: 'Ace Ventura', start: '2026-03-15T14:00:00Z', court: 'Court 10', round: 'Pool B', status: 'upcoming', href: '/matches/m3' },
  { matchId: 'm4', team1: 'Winner of Pool A', team2: 'Winner of Pool B', start: '2026-03-15T18:00:00Z', round: 'Final', status: 'upcoming', href: '/matches/m4' },
];
