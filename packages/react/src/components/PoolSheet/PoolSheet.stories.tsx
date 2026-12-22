import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import { PoolSheet } from './PoolSheet';

const teams = [
  { teamId: 'dig', name: 'Dig Deep', seed: 1 },
  { teamId: 'sand', name: 'Sandstorm', seed: 5 },
  { teamId: 'block', name: 'Block Party', seed: 9 },
  { teamId: 'net', name: 'Net Gains', seed: 13 },
];

const played = (matchId: string, team1Id: string, team2Id: string, ...sets: [number, number][]) => ({ matchId, team1Id, team2Id, status: 'completed' as const, sets });

const meta = {
  title: 'VolleyXP/Pool sheet',
  component: PoolSheet,
  args: {
    caption: 'Pool A sheet',
    teams,
    matches: [
      played('m1', 'dig', 'sand', [15, 21]),
      played('m2', 'dig', 'block', [21, 15]),
      played('m3', 'dig', 'net', [15, 21]),
      played('m4', 'sand', 'block', [21, 15]),
      played('m5', 'sand', 'net', [15, 21]),
      played('m6', 'block', 'net', [15, 21]),
    ],
  },
} satisfies Meta<typeof PoolSheet>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OneSetMatches: Story = {
  play: async ({ canvas }) => {
    // Each team is its row's header, and every opponent has a column.
    const rows = canvas.getAllByRole('row');
    await expect(within(rows[1]!).getByRole('rowheader')).toHaveTextContent('Dig Deep');
    await expect(canvas.getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Team', 'Dig Deep', 'Sandstorm', 'Block Party', 'Net Gains']);
    // Results are said in words from the row team's side, not shown by color alone.
    await expect(canvas.getByText('Dig Deep lost to Sandstorm, 15 to 21')).toBeInTheDocument();
    await expect(canvas.getByText('Sandstorm won against Dig Deep, 21 to 15')).toBeInTheDocument();
    await expect(canvas.getAllByText('21–15')).toHaveLength(6);
  },
};

export const SetScores: Story = {
  args: {
    matches: [
      played('m1', 'dig', 'sand', [18, 21], [16, 21]),
      played('m2', 'dig', 'block', [21, 15], [21, 19]),
      played('m3', 'dig', 'net', [12, 21], [19, 21]),
      played('m4', 'sand', 'block', [21, 18], [17, 21], [15, 11]),
      played('m5', 'sand', 'net', [19, 21], [20, 22]),
      played('m6', 'block', 'net', [14, 21], [18, 21]),
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Block Party lost to Sandstorm, 1 set to 2')).toBeInTheDocument();
    await expect(canvas.getByText('Sandstorm won against Block Party, 2 sets to 1')).toBeInTheDocument();
  },
};

export const InProgress: Story = {
  args: {
    matches: [
      played('m1', 'dig', 'sand', [15, 21]),
      { matchId: 'm2', team1Id: 'dig', team2Id: 'block', status: 'completed', forfeitWinnerId: 'dig' },
      { matchId: 'm3', team1Id: 'dig', team2Id: 'net', status: 'live', sets: [[18, 16]] },
      { matchId: 'm4', team1Id: 'sand', team2Id: 'block', status: 'upcoming', detail: 'Court 2, 2:00 PM' },
      { matchId: 'm5', team1Id: 'sand', team2Id: 'net', status: 'upcoming' },
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Block Party lost to Dig Deep by forfeit')).toBeInTheDocument();
    await expect(canvas.getByText('Net Gains against Dig Deep, live, 16 to 18')).toBeInTheDocument();
    await expect(canvas.getAllByText('Court 2, 2:00 PM')).toHaveLength(2);
    await expect(canvas.getByText('Block Party against Net Gains, not scheduled')).toBeInTheDocument();
  },
};

export const PressableMatches: Story = {
  args: { onMatchPress: fn() },
  play: async ({ args, canvas, userEvent }) => {
    // Each result is a button named by its sentence; a team's own cell is not.
    await expect(canvas.getAllByRole('button', { name: /won against|lost to/ })).toHaveLength(12);
    await userEvent.click(canvas.getByRole('button', { name: 'Net Gains won against Block Party, 21 to 15' }));
    await expect(args.onMatchPress).toHaveBeenCalledWith('m6');
  },
};

export const Phone: Story = {
  decorators: [(Story) => <div style={{ inlineSize: '22rem' }}>{Story()}</div>],
};
