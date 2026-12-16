import type { Meta, StoryObj } from '@storybook/react-native';
import { Bracket } from './Bracket';

const teams = Array.from({ length: 8 }, (_, index) => ({ id: `t${index + 1}`, name: ['Lopez/Reyes', 'Okafor/Lind', 'Sato/Mendes', 'Novak/Haddad', 'Whitfield/Castillo', 'Ibarra/Kowal', 'Park/Osei', 'Fischer/Mbeki'][index] ?? '', seed: index + 1 }));

const meta = {
  title: 'VolleyXP/Bracket',
  component: Bracket,
  args: {
    teams,
    matches: [
      { matchId: 'r1-m1', status: 'completed', winnerId: 't1', team1Score: { setScores: [21, 21], totalSets: 2 }, team2Score: { setScores: [15, 18], totalSets: 0 } },
      { matchId: 'r1-m2', status: 'live', location: 'Court 1', team1Score: { setScores: [21, 12], totalSets: 1 }, team2Score: { setScores: [18, 15], totalSets: 0 } },
    ],
  },
} satisfies Meta<typeof Bracket>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SingleElimination: Story = {};

export const DoubleElimination: Story = {
  args: { format: 'double' },
};
