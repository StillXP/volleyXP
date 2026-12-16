import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { StatTile } from './StatTile';

const meta = {
  title: 'VolleyXP/Stat tile',
  component: StatTile,
  args: { label: 'Matches won', value: 9, detail: 'of 12 played', change: { text: '+3 since last week', label: 'up 3 since last week', tone: 'positive' } },
  decorators: [(Story) => <div style={{ maxInlineSize: '16rem' }}>{Story()}</div>],
} satisfies Meta<typeof StatTile>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    // The label and figure are read together, once.
    await expect(canvas.getByText('Matches won: 9, of 12 played, up 3 since last week')).toBeInTheDocument();
  },
};

export const Link: Story = {
  args: { href: '/teams/net-gains/matches' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'Matches won: 9, of 12 played, up 3 since last week' })).toBeVisible();
  },
};

export const Button: Story = {
  args: { onPress: fn(), change: undefined, detail: undefined },
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Matches won: 9' }));
    await expect(args.onPress).toHaveBeenCalled();
  },
};

export const Variants: Story = {
  decorators: [(Story) => <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'repeat(auto-fill, minmax(12rem, 1fr))' }}>{Story()}</div>],
  render: () => (
    <>
      <StatTile label="Matches won" value={9} detail="of 12 played" />
      <StatTile label="Record" value="7–2" valueLabel="7 wins, 2 losses" change={{ text: '+1 win this week', tone: 'positive' }} />
      <StatTile label="Rank" value="5th" change={{ text: '−2 places', label: 'down 2 places', tone: 'negative' }} />
      <StatTile label="Set ratio" value="2.50" change={{ text: 'No change', tone: 'neutral' }} />
    </>
  ),
};
