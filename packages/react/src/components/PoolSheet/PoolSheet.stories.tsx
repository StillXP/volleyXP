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
  play: async ({ canvas }) => {
    // Each team is a card of its matches, with no line for the team itself.
    const card = canvas.getByRole('rowheader', { name: /Dig Deep/ }).closest('tr')!;
    await expect(card.querySelector('[data-label="Dig Deep"]')).not.toBeVisible();
    await expect(card.querySelector('[data-label="Sandstorm"]')).toBeVisible();
  },
};

// Pools run from 2 to 8 teams. Every pair plays once; the higher seed wins.
const eight = [
  ...teams,
  { teamId: 'ace', name: 'Ace Ventura', seed: 17 },
  { teamId: 'side', name: 'Sideout Kings', seed: 21 },
  { teamId: 'pass', name: 'Pass Masters', seed: 25 },
  { teamId: 'spike', name: 'Spike Lee', seed: 29 },
];
const roundRobin = (pool: typeof eight) =>
  pool.flatMap((team, index) => pool.slice(index + 1).map((other, step) => played(`${team.teamId}-${other.teamId}`, team.teamId, other.teamId, [21, 13 + ((index + step) % 7)])));

export const TwoTeams: Story = {
  args: { teams: teams.slice(0, 2), matches: [played('m1', 'dig', 'sand', [21, 17], [19, 21], [15, 12])] },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Team', 'Dig Deep', 'Sandstorm']);
    await expect(canvas.getByText('Dig Deep won against Sandstorm, 2 sets to 1')).toBeInTheDocument();
  },
};

export const EightTeams: Story = {
  args: { teams: eight, matches: roundRobin(eight) },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getAllByRole('columnheader')).toHaveLength(9);
    await expect(canvas.getAllByRole('row')).toHaveLength(9);
    // 28 matches, each shown from both sides.
    await expect(canvas.getAllByText(/won against/)).toHaveLength(28);
    await expect(canvas.getAllByText(/lost to/)).toHaveLength(28);
    // Every column is as wide as the others, whatever its team is called.
    const widths = canvas.getAllByRole('columnheader').map((header) => header.getBoundingClientRect().width);
    await expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(2);
    // A two-digit seed stays whole beside a name that takes two lines.
    const seeds = canvas.getAllByRole('rowheader').map((header) => header.querySelector('[class*=seed]')!.getBoundingClientRect().height);
    await expect(Math.max(...seeds)).toBe(Math.min(...seeds));
    // The table fits the width it is given, or scrolls inside its own region, never the page.
    const region = canvasElement.querySelector('[role="region"]')!;
    await expect(region.getBoundingClientRect().width).toBeLessThanOrEqual(canvasElement.getBoundingClientRect().width);
  },
};

export const EightTeamsScrolling: Story = {
  ...EightTeams,
  decorators: [(Story) => <div style={{ inlineSize: '48rem' }}>{Story()}</div>],
  play: async ({ canvas, canvasElement }) => {
    // Too wide for its space: it scrolls in its own region, and the Team column stays in view.
    const region = canvasElement.querySelector<HTMLElement>('[role="region"]')!;
    await expect(region.scrollWidth).toBeGreaterThan(region.clientWidth);
    region.scrollLeft = region.scrollWidth;
    await new Promise(requestAnimationFrame);
    const header = canvas.getByRole('rowheader', { name: /Spike Lee/ }).getBoundingClientRect();
    await expect(header.left).toBeGreaterThanOrEqual(region.getBoundingClientRect().left);
    await expect(canvasElement.querySelector('caption')!.getBoundingClientRect().left).toBeGreaterThanOrEqual(region.getBoundingClientRect().left);
  },
};

export const EightTeamsOnPhone: Story = {
  ...EightTeams,
  decorators: [(Story) => <div style={{ inlineSize: '22rem' }}>{Story()}</div>],
  play: async ({ canvas }) => {
    await expect(canvas.getAllByText(/won against/)).toHaveLength(28);
  },
};

// Where each team goes, once every match has a winner (0148).
const destinations = {
  dig: { label: 'Silver bracket', tone: 'info' as const, href: '#silver' },
  sand: { label: 'Gold bracket', tone: 'success' as const, href: '#gold' },
  block: { label: 'Eliminated' },
  net: { label: 'Gold bracket', tone: 'success' as const, href: '#gold' },
};
const placed = teams.map((team) => ({ ...team, destination: destinations[team.teamId as keyof typeof destinations] }));

export const Final: Story = {
  args: { teams: placed, onDestinationPress: fn() },
  play: async ({ args, canvas, userEvent }) => {
    // Each destination links there, named with the team; Eliminated goes nowhere.
    const gold = canvas.getByRole('link', { name: 'Net Gains advances to Gold bracket' });
    await expect(gold).toHaveAttribute('href', '#gold');
    await expect(canvas.getAllByRole('link')).toHaveLength(3);
    await expect(canvas.getByText('Eliminated')).toBeVisible();
    await expect(canvas.queryByRole('link', { name: /Eliminated/ })).toBeNull();
    // Eliminated goes nowhere, so it never presses, even when the app routes destinations.
    await expect(canvas.queryByRole('button', { name: /Eliminated/ })).toBeNull();
    await userEvent.click(gold);
    await expect(args.onDestinationPress).toHaveBeenCalledWith('net');
  },
};

export const FinalOnPhone: Story = {
  args: { teams: placed },
  decorators: [(Story) => <div style={{ inlineSize: '22rem' }}>{Story()}</div>],
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'Sandstorm advances to Gold bracket' })).toBeVisible();
  },
};

// Two sets that are both always played can end level, and the pool is still final.
export const Drawn: Story = {
  args: { teams: placed, hideCaption: true, matches: [played('m1', 'dig', 'sand', [21, 15], [18, 21]), ...meta.args.matches.slice(1)] },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getAllByText(/Dig Deep drew with Sandstorm, 1 set to 1/)).toHaveLength(1);
    await expect(canvas.getByRole('link', { name: 'Net Gains advances to Gold bracket' })).toBeVisible();
    // A hidden caption leaves no empty strip over the header.
    const top = (selector: string) => canvasElement.querySelector(selector)!.getBoundingClientRect().top;
    await expect(top('thead') - top('table')).toBeLessThan(2);
  },
};

export const NotFinalYet: Story = {
  args: { ...InProgress.args, teams: placed },
  play: async ({ canvas }) => {
    // Destinations wait until every match has a winner.
    await expect(canvas.queryByText('Gold bracket')).toBeNull();
    await expect(canvas.queryByText('Eliminated')).toBeNull();
  },
};
