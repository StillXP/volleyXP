import type { Meta, StoryObj } from '@storybook/react-native';
import { Stack } from '@squilp/react-native';
import { StatTile } from './StatTile';

const meta = {
  title: 'VolleyXP/Stat tile',
  component: StatTile,
  args: { label: 'Matches won', value: 9, detail: 'of 12 played', change: { text: '+3 since last week', label: 'up 3 since last week', tone: 'positive' } },
} satisfies Meta<typeof StatTile>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Variants: Story = {
  render: () => (
    <Stack gap="md">
      <StatTile label="Record" value="7–2" valueLabel="7 wins, 2 losses" change={{ text: '+1 win this week', tone: 'positive' }} />
      <StatTile label="Rank" value="5th" change={{ text: '−2 places', label: 'down 2 places', tone: 'negative' }} />
      <StatTile label="Set ratio" value="2.50" change={{ text: 'No change' }} />
    </Stack>
  ),
};
