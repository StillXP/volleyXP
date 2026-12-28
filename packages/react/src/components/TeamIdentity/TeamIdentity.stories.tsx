import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { TeamIdentity } from './TeamIdentity';

const meta = {
  title: 'VolleyXP/Team identity',
  component: TeamIdentity,
  args: { name: 'Net Gains VC', detail: 'Seed 3 · Open division' },
} satisfies Meta<typeof TeamIdentity>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    // The crest is decorative: the name beside it is what is read.
    await expect(canvas.getByText('Net Gains VC')).toBeVisible();
    await expect(canvas.queryByRole('img')).toBeNull();
  },
};

export const Link: Story = {
  args: { href: '/teams/net-gains' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: /Net Gains VC/ })).toHaveAttribute('href', '/teams/net-gains');
  },
};

export const Button: Story = {
  args: { onPress: fn() },
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: /Net Gains VC/ }));
    await expect(args.onPress).toHaveBeenCalled();
  },
};

export const LongName: Story = {
  args: { name: 'Zielinski/Castellanos-Whitfield', detail: undefined },
  play: async ({ canvas }) => {
    // Both players' names give the crest its initials.
    await expect(canvas.getByText('ZC')).toBeVisible();
  },
  decorators: [(Story) => <div style={{ inlineSize: '10rem' }}>{Story()}</div>],
};

export const Variants: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: '1rem', justifyItems: 'start' }}>
      <TeamIdentity name="Lopez/Reyes" size="sm" />
      <TeamIdentity name="Lopez/Reyes" detail="Seed 1" />
      <TeamIdentity name="Net Gains VC" detail="Open division" size="lg" />
      <TeamIdentity name="Dig Deep" detail="Seed 2" href="/teams/dig-deep" />
    </div>
  ),
};
