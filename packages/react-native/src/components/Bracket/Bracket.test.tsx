import { describe, expect, jest, test } from '@jest/globals';
import { act, fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import type { BracketMatchData } from '@volleyxp/core';
import { Bracket } from './Bracket.js';

// Opening a Modal takes longer than Jest's 5 seconds on CI's runners.
jest.setTimeout(20_000);

const teams = Array.from({ length: 8 }, (_, index) => ({ id: `t${index + 1}`, name: `Team ${index + 1}`, seed: index + 1 }));
const matches: BracketMatchData[] = [
  { matchId: 'r1-m1', status: 'completed', winnerId: 't1', team1Score: { setScores: [21, 21], totalSets: 2 }, team2Score: { setScores: [15, 18], totalSets: 0 } },
];

const layout = (width: number) => ({ nativeEvent: { layout: { width, height: 800, x: 0, y: 0 } } });

describe('Bracket', () => {
  test('on a phone, shows one round at a time as a list of matches named by their summaries', async () => {
    await render(<Bracket teams={teams} matches={matches} />);
    expect(screen.getByRole('button', { name: 'Quarterfinal - W1: Team 1 against Team 8, Completed, 2 to 0 in sets, won by Team 1' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Semifinal - W5:/ })).toBeNull();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Next round' }));
    expect(screen.getByRole('button', { name: /^Semifinal - W5: Team 1 against Winner of Quarterfinal - W2/ })).toBeTruthy();
  });

  test('wider, draws every round', async () => {
    await render(<Bracket teams={teams} format="double" />);
    await act(() => fireEvent(screen.getByLabelText('Bracket'), 'layout', layout(1024)));
    expect(screen.getByRole('button', { name: /^Grand Final:/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Winners Quarterfinal - W1:/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Next round' })).toBeNull();
  });

  test('a note goes under each round, asked for by its first match', async () => {
    const note = (id: string) => (id === 'r1-m1' ? '1 set to 28' : 'Best of 3 to 21');
    await render(<Bracket teams={teams} roundNote={note} />);
    expect(screen.getByText('1 set to 28')).toBeTruthy();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Next round' }));
    expect(screen.getByText('Best of 3 to 21')).toBeTruthy();
  });

  test('a match opens its details, with where its winner and loser go, and View moves them on', async () => {
    await render(<Bracket teams={teams} matches={matches} />);
    const user = userEvent.setup();
    await user.press(screen.getByRole('button', { name: /^Quarterfinal - W1:/ }));
    expect(screen.getByLabelText('Team 1 advance to Semifinal - W5')).toBeTruthy();
    expect(screen.getByLabelText('Team 8 place 5th')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Video unavailable' })).toBeDisabled();
    await user.press(screen.getByRole('button', { name: 'View' }));
    expect(screen.getByLabelText('Semifinal - W5')).toBeTruthy();
    await user.press(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByLabelText('Semifinal - W5')).toBeNull();
  });
});
