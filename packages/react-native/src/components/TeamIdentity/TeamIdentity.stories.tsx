import type { Meta, StoryObj } from '@storybook/react-native';
import { Stack } from '@squilp/react-native';
import { TeamIdentity } from './TeamIdentity';

const meta = {
  title: 'VolleyXP/Team identity',
  component: TeamIdentity,
  args: { name: 'Net Gains VC', detail: 'Seed 3 · Open division' },
} satisfies Meta<typeof TeamIdentity>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Pressable: Story = {
  args: { onPress: () => {} },
};

export const Variants: Story = {
  render: () => (
    <Stack gap="lg">
      <TeamIdentity name="Lopez/Reyes" size="sm" />
      <TeamIdentity name="Lopez/Reyes" detail="Seed 1" />
      <TeamIdentity name="Net Gains VC" detail="Open division" size="lg" />
    </Stack>
  ),
};
