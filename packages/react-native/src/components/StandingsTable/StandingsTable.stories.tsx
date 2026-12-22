import type { Meta, StoryObj } from '@storybook/react-native';
import { StandingsTable } from './StandingsTable';

const team = (name: string, wins: number, losses: number, setsWon: number, setsLost: number, rank?: number) => ({ teamId: name, name, wins, losses, setsWon, setsLost, ...(rank && { rank }) });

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

export const Default: Story = {};
