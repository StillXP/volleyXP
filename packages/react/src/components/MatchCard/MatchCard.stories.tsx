import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { MatchCard } from './MatchCard';

const side = (name: string, seed: number, setScores?: number[], totalSets?: number, winner = false) => ({ name, seed, teamId: name, placeholder: false, winner, ...(setScores && { setScores }), ...(totalSets !== undefined && { totalSets }) });

const meta = {
  title: 'VolleyXP/Match card',
  component: MatchCard,
  args: {
    shortId: 'W1',
    status: 'completed',
    team1: side('Quinn/Barros', 16, [21, 21], 2, true),
    team2: side('Zielinski/Castellanos', 17, [14, 18], 0),
  },
  decorators: [(Story) => <div style={{ maxInlineSize: '20rem', paddingInlineStart: '1.5rem' }}>{Story()}</div>],
} satisfies Meta<typeof MatchCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Completed: Story = {
  play: async ({ canvas }) => {
    // The winner is named in words too, not only by weight and color.
    await expect(canvas.getByText(', won', { exact: false })).toBeInTheDocument();
    await expect(canvas.getByText('Completed')).toBeVisible();
  },
};

export const Live: Story = {
  args: { status: 'live', location: 'Court 1', team1: side('Lopez/Reyes', 1, [21, 12], 1), team2: side('Whitfield/Castillo', 5, [18, 15], 0) },
};

export const Upcoming: Story = {
  args: {
    status: 'upcoming',
    shortId: 'W20',
    location: 'Court 2',
    startTime: '12:00 PM',
    team1: { name: 'Winner of Round of 16 - W12', placeholder: true, winner: false },
    team2: { name: 'Winner of Round of 16 - W13', placeholder: true, winner: false },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Court 2')).toBeVisible();
    await expect(canvas.getByText('12:00 PM')).toBeVisible();
  },
};

// The team under the pointer: green where it won, red where it lost.
export const Highlighted: Story = {
  args: { highlightedTeamId: 'Quinn/Barros' },
};

// Only the teams, as a match's details show them.
export const ScoreOnly: Story = {
  args: { scoreOnly: true },
  play: async ({ canvas }) => {
    await expect(canvas.queryByText('W1')).toBeNull();
    await expect(canvas.queryByText('Completed')).toBeNull();
  },
};
