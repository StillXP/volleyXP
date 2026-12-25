import type { Meta, StoryObj } from '@storybook/react-native';
import { MatchCard } from './MatchCard';

const meta = {
  title: 'VolleyXP/Match card',
  component: MatchCard,
  args: {
    title: 'Men’s · Winners quarterfinal',
    shortId: 'W9',
    status: 'completed',
    team1: { name: 'Lopez/Reyes', seed: 1, placeholder: false, setScores: [21, 21], totalSets: 2, winner: true },
    team2: { name: 'Grant/Lund', seed: 8, placeholder: false, setScores: [14, 17], totalSets: 0, winner: false },
  },
} satisfies Meta<typeof MatchCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithTitle: Story = {};

export const OneTeamKnown: Story = {
  args: {
    title: 'Women’s · Losers round 3',
    shortId: 'L9',
    status: 'upcoming',
    location: 'Court 4',
    team1: { name: 'Winner of L5', placeholder: true, winner: false },
    team2: { name: 'Shaw/Kent', seed: 6, placeholder: false, winner: false },
  },
};
