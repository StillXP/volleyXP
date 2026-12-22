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
