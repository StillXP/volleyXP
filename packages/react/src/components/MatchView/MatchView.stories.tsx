import type { Meta, StoryObj } from '@storybook/react-vite';
import { bracketView } from '@volleyxp/core';
import { expect, fn, within } from 'storybook/test';
import { demoMatches, demoTeams } from '../demo';
import { MatchView } from './MatchView';

const view = bracketView(demoTeams(8), demoMatches);

const meta = {
  title: 'VolleyXP/Match view',
  component: MatchView,
  args: { match: view.matches['r1-m1']!, open: true, onClose: fn(), onNavigate: fn() },
} satisfies Meta<typeof MatchView>;

export default meta;
type Story = StoryObj<typeof meta>;

// Played: the winner's path is green and the loser's red, each named for its team.
export const Completed: Story = {
  play: async ({ args, userEvent }) => {
    const details = within(document.body).getByRole('dialog', { name: 'Quarterfinal - W1' });
    await expect(within(details).getByText('Lopez/Reyes advance to')).toBeVisible();
    await userEvent.click(within(details).getByRole('button', { name: 'View' }));
    await expect(args.onNavigate).toHaveBeenCalledWith('r2-m1');
    await userEvent.click(within(details).getByRole('button', { name: 'Close' }));
    await expect(args.onClose).toHaveBeenCalled();
  },
};

export const Live: Story = {
  args: { match: view.matches['r2-m1']! },
};

export const Upcoming: Story = {
  args: { match: view.matches['r3-m1']! },
  play: async () => {
    const details = within(document.body).getByRole('dialog', { name: 'Final - W7' });
    await expect(within(details).getByText('Winner places')).toBeVisible();
    await expect(within(details).getByText('Center court')).toBeVisible();
  },
};
