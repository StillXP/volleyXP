import { describe, expect, jest, test } from '@jest/globals';
import { render, screen, userEvent } from '@testing-library/react-native';
import type { FilterBarFilter } from '@volleyxp/core';
import { FilterBar } from './FilterBar.js';

jest.setTimeout(20_000);

const filters: FilterBarFilter[] = [
  { key: 'season', label: 'Season', allLabel: 'All seasons', options: [{ value: '2026', label: '2026' }, { value: '2027', label: '2027' }] },
  { key: 'division', label: 'Division', allLabel: 'All divisions', options: [{ value: 'open', label: 'Open' }] },
];

describe('FilterBar', () => {
  test('shows active filters as tags that remove them, and clears them all', async () => {
    const onValuesChange = jest.fn();
    await render(<FilterBar filters={filters} defaultValues={{ season: '2027', division: 'open' }} onValuesChange={onValuesChange} resultCount={3} />);
    const user = userEvent.setup();
    expect(screen.getByText('3 results')).toBeTruthy();
    await user.press(screen.getByRole('button', { name: 'Remove Season: 2027' }));
    expect(onValuesChange).toHaveBeenLastCalledWith({ season: '', division: 'open' });
    await user.press(screen.getByRole('button', { name: 'Clear filters' }));
    expect(onValuesChange).toHaveBeenLastCalledWith({ season: '', division: '' });
    expect(screen.queryByLabelText('Active filters')).toBeNull();
  });

  test('shows the all choice when no filter is on', async () => {
    await render(<FilterBar filters={filters} searchLabel="Search teams" />);
    expect(screen.getByText('All seasons')).toBeTruthy();
    expect(screen.queryByLabelText('Active filters')).toBeNull();
  });
});
