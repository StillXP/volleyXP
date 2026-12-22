import type { Meta, StoryObj } from '@storybook/react-native';
import { ScheduleList } from './ScheduleList';

const meta = {
  title: 'VolleyXP/Schedule list',
  component: ScheduleList,
  args: {
    timeZone: 'America/Chicago',
    groupings: ['day', 'court', 'round'],
    matches: [
      { matchId: 'm1', team1: 'Dig Deep', team2: 'Net Gains VC', start: '2026-03-14T15:00:00Z', court: 'Court 2', round: 'Pool A', status: 'completed', result: '2–0' },
      { matchId: 'm2', team1: 'Block Party', team2: 'Sandstorm', start: '2026-03-14T16:00:00Z', court: 'Court 10', round: 'Pool A', status: 'live' },
      { matchId: 'm3', team1: 'Sandstorm', team2: 'Ace Ventura', start: '2026-03-15T14:00:00Z', court: 'Court 10', round: 'Pool B', status: 'upcoming' },
    ],
  },
} satisfies Meta<typeof ScheduleList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
