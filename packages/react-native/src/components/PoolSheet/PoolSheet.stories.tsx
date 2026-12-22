import type { Meta, StoryObj } from '@storybook/react-native';
import { PoolSheet } from './PoolSheet';

const played = (matchId: string, team1Id: string, team2Id: string, ...sets: [number, number][]) => ({ matchId, team1Id, team2Id, status: 'completed' as const, sets });

const meta = {
  title: 'VolleyXP/Pool sheet',
  component: PoolSheet,
  args: {
    caption: 'Pool A sheet',
    teams: [
      { teamId: 'dig', name: 'Dig Deep', seed: 1 },
      { teamId: 'sand', name: 'Sandstorm', seed: 5 },
      { teamId: 'block', name: 'Block Party', seed: 9 },
      { teamId: 'net', name: 'Net Gains', seed: 13 },
    ],
    matches: [
      played('m1', 'dig', 'sand', [15, 21]),
      played('m2', 'dig', 'block', [21, 15]),
      { matchId: 'm3', team1Id: 'dig', team2Id: 'net', status: 'live', sets: [[18, 16]] },
      played('m4', 'sand', 'block', [21, 15]),
      { matchId: 'm5', team1Id: 'sand', team2Id: 'net', status: 'upcoming', detail: 'Court 2, 2:00 PM' },
      { matchId: 'm6', team1Id: 'block', team2Id: 'net', status: 'completed', forfeitWinnerId: 'net' },
    ],
  },
} satisfies Meta<typeof PoolSheet>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

// Pools run from 2 to 8 teams. Every pair plays once; the higher seed wins.
const pool = (size: number) => Array.from({ length: size }, (_, index) => ({ teamId: `t${index}`, name: `Team ${index + 1}`, seed: index * 4 + 1 }));
const roundRobin = (teams: { teamId: string }[]) => teams.flatMap((team, index) => teams.slice(index + 1).map((other) => played(`${team.teamId}-${other.teamId}`, team.teamId, other.teamId, [21, 15])));

export const TwoTeams: Story = { args: { teams: pool(2), matches: roundRobin(pool(2)) } };

export const EightTeams: Story = { args: { teams: pool(8), matches: roundRobin(pool(8)) } };

// Once every match has a winner, each team's destination shows beside its name (0148).
const gold = { label: 'Gold bracket', tone: 'success' as const, href: 'https://volleyxp.com/brackets/gold' };
export const Final: Story = {
  args: {
    teams: [
      { teamId: 'dig', name: 'Dig Deep', seed: 1, destination: { label: 'Silver bracket', tone: 'info' as const, href: 'https://volleyxp.com/brackets/silver' } },
      { teamId: 'sand', name: 'Sandstorm', seed: 5, destination: gold },
      { teamId: 'block', name: 'Block Party', seed: 9, destination: { label: 'Eliminated' } },
      { teamId: 'net', name: 'Net Gains', seed: 13, destination: gold },
    ],
    matches: [
      played('m1', 'dig', 'sand', [15, 21]),
      played('m2', 'dig', 'block', [21, 15]),
      played('m3', 'dig', 'net', [15, 21]),
      played('m4', 'sand', 'block', [21, 15]),
      played('m5', 'sand', 'net', [15, 21]),
      played('m6', 'block', 'net', [15, 21]),
    ],
  },
};
