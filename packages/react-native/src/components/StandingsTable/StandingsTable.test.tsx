import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { render, screen, userEvent } from '@testing-library/react-native';
import { useWindowDimensions } from 'react-native';
import { StandingsTable } from './StandingsTable.js';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: jest.fn() }));
const dimensions = useWindowDimensions as jest.MockedFunction<typeof useWindowDimensions>;

const team = (name: string, wins: number, losses: number, setsWon: number, setsLost: number, rank?: number) => ({ teamId: name, name, wins, losses, setsWon, setsLost, ...(rank && { rank }) });
const teams = [team('Dig Deep', 4, 0, 8, 1), team('Net Gains VC', 3, 1, 6, 3), team('Sandstorm', 2, 2, 5, 5, 3), team('Block Party', 2, 2, 4, 5, 3), team('Ace Ventura', 0, 4, 1, 8)];
const order = () => screen.getAllByText(/^(Dig Deep|Net Gains VC|Sandstorm|Block Party|Ace Ventura)$/).map((node) => node.props.children);

describe('StandingsTable', () => {
  beforeEach(() => dimensions.mockReturnValue({ width: 1180, height: 800, scale: 2, fontScale: 1 }));

  test('marks the teams that reach the playoffs, in words', async () => {
    await render(<StandingsTable caption="Pool A standings" teams={teams} advancing={2} />);
    expect(screen.getAllByText('Playoffs')).toHaveLength(2);
    expect(screen.getByText('The top 2 teams reach the playoffs.')).toBeTruthy();
    expect(screen.getAllByLabelText('tied for 3rd')).toHaveLength(2);
    expect(screen.getByLabelText('4 wins, 0 losses')).toBeTruthy();
  });

  test('sorts by set ratio when asked', async () => {
    await render(<StandingsTable caption="Pool A standings" teams={teams} />);
    expect(order()[0]).toBe('Dig Deep');
    await userEvent.setup().press(screen.getByRole('button', { name: 'Set ratio' }));
    expect(order()[0]).toBe('Ace Ventura');
  });

  test('on a phone, shows each team as a card', async () => {
    dimensions.mockReturnValue({ width: 375, height: 800, scale: 2, fontScale: 1 });
    await render(<StandingsTable caption="Pool A standings" teams={teams} />);
    expect(screen.getAllByText('Record')).toHaveLength(6);
  });

  test('shows a settled destination in place of Playoffs', async () => {
    const placed = teams.map((entry, index) => ({ ...entry, destination: index < 2 ? { label: 'Gold bracket', tone: 'success' as const, href: '/brackets/gold' } : { label: 'Eliminated' } }));
    await render(<StandingsTable caption="Pool A standings" teams={placed} advancing={2} />);
    expect(screen.queryByText('Playoffs')).toBeNull();
    expect(screen.getByRole('link', { name: 'Dig Deep advances to Gold bracket' })).toBeTruthy();
    expect(screen.getAllByText('Eliminated')).toHaveLength(3);
  });
});
