import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { render, screen, userEvent } from '@testing-library/react-native';
import { useWindowDimensions } from 'react-native';
import { PoolSheet } from './PoolSheet.js';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: jest.fn() }));
const dimensions = useWindowDimensions as jest.MockedFunction<typeof useWindowDimensions>;

const teams = [
  { teamId: 'dig', name: 'Dig Deep', seed: 1 },
  { teamId: 'sand', name: 'Sandstorm', seed: 5 },
  { teamId: 'block', name: 'Block Party', seed: 9 },
];
const matches = [
  { matchId: 'm1', team1Id: 'dig', team2Id: 'sand', status: 'completed' as const, sets: [[15, 21]] as [number, number][] },
  { matchId: 'm2', team1Id: 'dig', team2Id: 'block', status: 'completed' as const, forfeitWinnerId: 'dig' },
  { matchId: 'm3', team1Id: 'sand', team2Id: 'block', status: 'upcoming' as const, detail: 'Court 2, 2:00 PM' },
];

describe('PoolSheet', () => {
  beforeEach(() => dimensions.mockReturnValue({ width: 1180, height: 800, scale: 2, fontScale: 1 }));

  test('says each result in words, from each team’s side', async () => {
    await render(<PoolSheet caption="Pool A sheet" teams={teams} matches={matches} />);
    expect(screen.getByLabelText('Dig Deep lost to Sandstorm, 15 to 21')).toBeTruthy();
    expect(screen.getByLabelText('Sandstorm won against Dig Deep, 21 to 15')).toBeTruthy();
    expect(screen.getByLabelText('Block Party lost to Dig Deep by forfeit')).toBeTruthy();
    expect(screen.getByLabelText('Sandstorm against Block Party, upcoming, Court 2, 2:00 PM')).toBeTruthy();
    expect(screen.getByLabelText('Dig Deep, seed 1')).toBeTruthy();
  });

  test('opens a match when its result is pressed', async () => {
    const onMatchPress = jest.fn();
    await render(<PoolSheet caption="Pool A sheet" teams={teams} matches={matches} onMatchPress={onMatchPress} />);
    await userEvent.setup().press(screen.getByRole('button', { name: 'Dig Deep won against Block Party by forfeit' }));
    expect(onMatchPress).toHaveBeenCalledWith('m2');
  });

  test('on a phone, shows each team as a card of its matches', async () => {
    dimensions.mockReturnValue({ width: 375, height: 800, scale: 2, fontScale: 1 });
    await render(<PoolSheet caption="Pool A sheet" teams={teams} matches={matches} />);
    // Sandstorm names its own card, and labels a cell in each of the three cards.
    expect(screen.getAllByText('Sandstorm')).toHaveLength(4);
  });

  // Pools run from 2 to 8 teams. Every pair plays once.
  const pool = (size: number) => Array.from({ length: size }, (_, index) => ({ teamId: `t${index}`, name: `Team ${index + 1}`, seed: index + 1 }));
  // Whether anything in the rendered tree scrolls sideways.
  const sideways = () => JSON.stringify(screen.toJSON()).includes('"horizontal":true');
  const roundRobin = (pool: { teamId: string }[]) =>
    pool.flatMap((team, index) => pool.slice(index + 1).map((other) => ({ matchId: `${team.teamId}-${other.teamId}`, team1Id: team.teamId, team2Id: other.teamId, status: 'completed' as const, sets: [[21, 15]] as [number, number][] })));

  test('lays out a pool of 2 teams', async () => {
    const two = pool(2);
    await render(<PoolSheet caption="Pool A sheet" teams={two} matches={roundRobin(two)} />);
    expect(screen.getByLabelText('Team 1 won against Team 2, 21 to 15')).toBeTruthy();
    expect(screen.getByLabelText('Team 2 lost to Team 1, 15 to 21')).toBeTruthy();
  });

  test('lays out a pool of 8 teams, scrolling sideways on a tablet when it must', async () => {
    dimensions.mockReturnValue({ width: 820, height: 1180, scale: 2, fontScale: 1 });
    const eight = pool(8);
    await render(<PoolSheet caption="Pool A sheet" teams={eight} matches={roundRobin(eight)} />);
    // 28 matches, each said from both sides.
    expect(screen.getAllByLabelText(/won against/)).toHaveLength(28);
    expect(screen.getAllByLabelText(/lost to/)).toHaveLength(28);
    expect(sideways()).toBe(true);
  });

  test('on a phone, a pool of 8 teams is 8 cards, with no sideways scrolling', async () => {
    dimensions.mockReturnValue({ width: 375, height: 800, scale: 2, fontScale: 1 });
    const eight = pool(8);
    await render(<PoolSheet caption="Pool A sheet" teams={eight} matches={roundRobin(eight)} />);
    expect(screen.getAllByLabelText(/won against/)).toHaveLength(28);
    expect(sideways()).toBe(false);
  });
});
