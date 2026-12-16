import type { Meta, StoryObj } from '@storybook/react-vite';
import type { FilterBarFilter } from '@volleyxp/core';
import { useState } from 'react';
import { expect, fn } from 'storybook/test';
import { FilterBar } from './FilterBar';

const filters: FilterBarFilter[] = [
  { key: 'season', label: 'Season', allLabel: 'All seasons', options: [{ value: '2026', label: '2026' }, { value: '2027', label: '2027' }] },
  { key: 'division', label: 'Division', allLabel: 'All divisions', options: [{ value: 'open', label: 'Open' }, { value: 'coed', label: 'Coed' }] },
];

const teamCount = (count: number) => (count === 1 ? '1 team' : `${count} teams`);

const meta = {
  title: 'VolleyXP/Filter bar',
  component: FilterBar,
  args: { filters, searchLabel: 'Search teams', onValuesChange: fn(), resultCount: 12, resultText: teamCount },
} satisfies Meta<typeof FilterBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.selectOptions(canvas.getByRole('combobox', { name: 'Division' }), 'Coed');
    await expect(args.onValuesChange).toHaveBeenLastCalledWith({ division: 'coed' });
    // The active filter shows as a tag that removes it.
    await userEvent.click(canvas.getByRole('button', { name: 'Remove Division: Coed' }));
    await expect(args.onValuesChange).toHaveBeenLastCalledWith({ division: '' });
    await expect(canvas.getByRole('status')).toHaveTextContent('12 teams');
  },
};

export const Active: Story = {
  args: { defaultValues: { season: '2027', division: 'open' } },
  play: async ({ canvas, args, userEvent }) => {
    await expect(canvas.getByRole('group', { name: 'Active filters' })).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: 'Clear filters' }));
    await expect(args.onValuesChange).toHaveBeenLastCalledWith({ season: '', division: '' });
    await expect(canvas.queryByRole('group', { name: 'Active filters' })).toBeNull();
  },
};

const teams = ['Dig Deep', 'Net Gains VC', 'Sandstorm', 'Block Party', 'Ace Ventura'];

function Filtering() {
  const [query, setQuery] = useState('');
  const shown = teams.filter((team) => team.toLowerCase().includes(query.toLowerCase()));
  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <FilterBar filters={filters} searchLabel="Search teams" query={query} onQueryChange={setQuery} resultCount={shown.length} resultText={teamCount} />
      <ul>
        {shown.map((team) => (
          <li key={team}>{team}</li>
        ))}
      </ul>
    </div>
  );
}

export const WithResults: Story = {
  render: () => <Filtering />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole('searchbox', { name: 'Search teams' }), 'sand');
    await expect(canvas.getByRole('status')).toHaveTextContent('1 team');
  },
};
