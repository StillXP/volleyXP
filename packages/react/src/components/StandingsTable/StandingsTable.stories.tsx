import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { StandingsTable } from './StandingsTable';

const team = (name: string, wins: number, losses: number, setsWon: number, setsLost: number, rank?: number) => ({ teamId: name, name, href: `/teams/${name}`, wins, losses, setsWon, setsLost, ...(rank && { rank }) });

const meta = {
  title: 'VolleyXP/Standings table',
  component: StandingsTable,
  args: {
    caption: 'Pool A standings',
    advancing: 2,
    teams: [team('Dig Deep', 4, 0, 8, 1), team('Net Gains VC', 3, 1, 6, 3), team('Sandstorm', 2, 2, 5, 5, 3), team('Block Party', 2, 2, 4, 5, 3), team('Ace Ventura', 0, 4, 1, 8)],
  },
} satisfies Meta<typeof StandingsTable>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    // Teams that reach the playoffs are marked in words, not only by color.
    await expect(canvas.getAllByText('Playoffs')).toHaveLength(2);
    await expect(canvas.getByText('The top 2 teams reach the playoffs.')).toBeVisible();
    // A shared rank is read in words.
    await expect(canvas.getAllByText('tied for 3rd')).toHaveLength(2);
    await expect(canvas.getByText('4 wins, 0 losses')).toBeInTheDocument();
  },
};

export const SortedByRatio: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Set ratio' }));
    const rows = canvas.getAllByRole('row');
    await expect(within(rows[1]!).getByRole('rowheader')).toHaveTextContent('Ace Ventura');
  },
};

export const NoPlayoffs: Story = {
  args: { advancing: undefined },
};

export const Phone: Story = {
  decorators: [(Story) => <div style={{ inlineSize: '22rem' }}>{Story()}</div>],
};

// Once each team's next stop is settled, its destination replaces Playoffs (0148).
const gold = { label: 'Gold bracket', tone: 'success' as const, href: '#gold' };
const silver = { label: 'Silver bracket', tone: 'info' as const, href: '#silver' };
const out = { label: 'Eliminated' };

export const Destinations: Story = {
  args: {
    teams: [
      { ...team('Dig Deep', 4, 0, 8, 1), destination: gold },
      { ...team('Net Gains VC', 3, 1, 6, 3), destination: gold },
      { ...team('Sandstorm', 2, 2, 5, 5, 3), destination: silver },
      { ...team('Block Party', 2, 2, 4, 5, 3), destination: silver },
      { ...team('Ace Ventura', 0, 4, 1, 8), destination: out },
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.queryByText('Playoffs')).toBeNull();
    await expect(canvas.getByRole('link', { name: 'Dig Deep advances to Gold bracket' })).toHaveAttribute('href', '#gold');
    await expect(canvas.getByRole('link', { name: 'Sandstorm advances to Silver bracket' })).toBeVisible();
    await expect(canvas.getByText('Eliminated')).toBeVisible();
    await expect(canvas.queryByRole('link', { name: /Eliminated/ })).toBeNull();
  },
};

export const DestinationsOnPhone: Story = {
  ...Destinations,
  decorators: [(Story) => <div style={{ inlineSize: '22rem' }}>{Story()}</div>],
};
