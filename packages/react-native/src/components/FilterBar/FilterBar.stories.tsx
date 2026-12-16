import type { Meta, StoryObj } from '@storybook/react-native';
import { FilterBar } from './FilterBar';

const meta = {
  title: 'VolleyXP/Filter bar',
  component: FilterBar,
  args: {
    searchLabel: 'Search teams',
    resultCount: 12,
    defaultValues: { season: '2027' },
    filters: [
      { key: 'season', label: 'Season', allLabel: 'All seasons', options: [{ value: '2026', label: '2026' }, { value: '2027', label: '2027' }] },
      { key: 'division', label: 'Division', allLabel: 'All divisions', options: [{ value: 'open', label: 'Open' }, { value: 'coed', label: 'Coed' }] },
    ],
  },
} satisfies Meta<typeof FilterBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
