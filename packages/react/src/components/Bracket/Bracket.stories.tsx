import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { demoMatches, demoTeams } from '../demo';
import { Bracket } from './Bracket';

const meta = {
  title: 'VolleyXP/Bracket',
  component: Bracket,
  args: { teams: demoTeams(8), matches: demoMatches },
} satisfies Meta<typeof Bracket>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SingleElimination: Story = {
  play: async ({ canvas, userEvent }) => {
    const tree = canvas.getByRole('tree', { name: 'Bracket' });
    const first = within(tree).getByRole('treeitem', { name: /^Quarterfinal - W1:/ });
    // The winner has the most sets: the summary says so.
    within(tree).getByRole('treeitem', { name: /^Quarterfinal - W2: .*1 to 2 in sets, won by Whitfield\/Castillo/ });
    within(tree).getByRole('treeitem', { name: /^Quarterfinal - W4: .*1 to 2 in sets, won by Ibarra\/Kowal/ });
    // One tab stop for the whole bracket; arrow keys move as it is drawn.
    await userEvent.tab();
    await expect(first).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    await expect(within(tree).getByRole('treeitem', { name: /^Quarterfinal - W2:/ })).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    const semi = within(tree).getByRole('treeitem', { name: /^Semifinal - W5:/ });
    await expect(semi).toHaveFocus();
    await expect(semi).toHaveAttribute('aria-level', '2');
    await userEvent.keyboard('{ArrowLeft}');
    await expect(first).toHaveFocus();
    await userEvent.keyboard('{End}');
    await expect(within(tree).getByRole('treeitem', { name: /^Final - W7:/ })).toHaveFocus();
  },
};

export const MatchDetails: Story = {
  play: async ({ canvas, userEvent }) => {
    const match = canvas.getByRole('treeitem', { name: /^Quarterfinal - W1:/ });
    await userEvent.click(match);
    // The dialog is in the top layer, outside the story's canvas.
    const page = within(document.body);
    const details = await page.findByRole('dialog', { name: 'Quarterfinal - W1' });
    await expect(details).toHaveFocus();
    await expect(within(details).getByRole('group', { name: 'Lopez/Reyes advance to Semifinal - W5' })).toBeVisible();
    await expect(within(details).getByRole('group', { name: 'Fischer/Mbeki place 5th' })).toBeVisible();
    await expect(within(details).getByRole('button', { name: 'Video unavailable' })).toBeDisabled();
    // View moves the details to the match the winner plays next.
    await userEvent.click(within(details).getByRole('button', { name: 'View' }));
    await expect(await page.findByRole('dialog', { name: 'Semifinal - W5' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Watch live' })).toBeEnabled();
    // Escape closes them and hands focus back to that match.
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(canvas.getByRole('treeitem', { name: /^Semifinal - W5:/ })).toHaveFocus());
    await expect(page.queryByRole('dialog')).toBeNull();
  },
};

// The pointer on a team highlights its rows and lights the lines of the matches it won.
export const TeamPath: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const [row] = within(canvasElement).getAllByText('Lopez/Reyes');
    await userEvent.hover(row!);
    await waitFor(() => expect(canvasElement.querySelectorAll('[class*="wonOut"]').length).toBe(1));
  },
};

export const DoubleElimination: Story = {
  args: { format: 'double', matches: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('treeitem', { name: /^Grand Final:/ })).toBeInTheDocument();
    await expect(canvas.getByRole('treeitem', { name: /^Losers Final - L\d+:/ })).toBeInTheDocument();
  },
};

// A line under each round's name, here for how its matches are played.
export const RoundNotes: Story = {
  args: { roundNote: (matchId) => (matchId.startsWith('r1-') ? '1 set to 28' : 'Best of 3 to 21') },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('1 set to 28', { selector: '[class*="roundNote"]' })).toBeVisible();
    await expect(canvas.getAllByText('Best of 3 to 21')).toHaveLength(2);
  },
};

export const Byes: Story = {
  args: { teams: demoTeams(13), matches: [] },
};

export const Phone: Story = {
  decorators: [(Story) => <div style={{ inlineSize: '22rem' }}>{Story()}</div>],
  play: async ({ canvas, userEvent }) => {
    // One round at a time: the semifinals are hidden until the pager moves on.
    await expect(canvas.getByRole('treeitem', { name: /^Quarterfinal - W1:/ })).toBeVisible();
    await expect(canvas.queryByRole('treeitem', { name: /^Semifinal - W5:/ })).toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: 'Next round' }));
    await expect(await canvas.findByRole('treeitem', { name: /^Semifinal - W5:/ })).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'Previous round' })).toBeEnabled();
  },
};
