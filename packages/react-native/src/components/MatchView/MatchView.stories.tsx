import type { Meta, StoryObj } from '@storybook/react-native';
import { bracketView } from '@volleyxp/core';
import { MatchView } from './MatchView';

const teams = ['Lopez/Reyes', 'Okafor/Lind', 'Sato/Mendes', 'Novak/Haddad', 'Whitfield/Castillo', 'Ibarra/Kowal', 'Park/Osei', 'Fischer/Mbeki'].map((name, index) => ({ id: `t${index + 1}`, name, seed: index + 1 }));
const view = bracketView(teams, [
  { matchId: 'r1-m1', status: 'completed', winnerId: 't1', team1Score: { setScores: [21, 21], totalSets: 2 }, team2Score: { setScores: [15, 18], totalSets: 0 } },
  { matchId: 'r1-m2', status: 'upcoming', location: 'Court 2', startTime: '2:00 PM' },
]);

const meta = {
  title: 'VolleyXP/Match view',
  component: MatchView,
  args: { match: view.matches['r1-m1']!, open: true, onClose: () => {}, onNavigate: () => {}, shareUrl: 'https://squilp.vercel.app/volleyxp/bracket/' },
} satisfies Meta<typeof MatchView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Completed: Story = {};

export const Upcoming: Story = {
  args: { match: view.matches['r1-m2']! },
};
