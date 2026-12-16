import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { scheduleDemo } from './schedule.demo';
import { ScheduleList } from './ScheduleList';

const meta = {
  title: 'VolleyXP/Schedule list',
  component: ScheduleList,
  args: { matches: scheduleDemo, timeZone: 'America/Chicago' },
} satisfies Meta<typeof ScheduleList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ByDay: Story = {
  play: async ({ canvas }) => {
    // Each group is a heading over a list named by it.
    await expect(canvas.getAllByRole('heading', { level: 2 })).toHaveLength(2);
    await expect(canvas.getByRole('list', { name: /Mar 14, 2026/ })).toBeVisible();
    await expect(canvas.getByRole('link', { name: /Block Party vs Sandstorm/ })).toHaveAttribute('href', '/matches/m2');
    await expect(canvas.getByText('Live')).toBeVisible();
  },
};

export const Groupings: Story = {
  args: { groupings: ['day', 'court', 'round'], onGroupByChange: fn() },
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole('tab', { name: 'Court' }));
    await expect(args.onGroupByChange).toHaveBeenCalledWith('court');
    const headings = canvas.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    await expect(headings).toEqual(['Court 2', 'Court 10', 'Court to be decided']);
  },
};

export const Pressable: Story = {
  args: { onMatchPress: fn() },
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: /Dig Deep vs Net Gains VC/ }));
    await expect(args.onMatchPress).toHaveBeenCalledWith('m1');
  },
};

export const Empty: Story = {
  args: { matches: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('No matches scheduled')).toBeVisible();
  },
};
