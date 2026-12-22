import { describe, expect, test } from '@jest/globals';
import { beach, indoor, scoreOf, type ScoreEvent, type Side } from './scoring';

let next = 0;
const point = (side: Side): ScoreEvent => ({ id: `e${(next += 1)}`, matchId: 'm', kind: 'point', side, at: next });
const undo = (): ScoreEvent => ({ id: `e${(next += 1)}`, matchId: 'm', kind: 'undo', at: next });
// Points in turn while both sides have some left, so neither wins a set early;
// then the rest, so the side with more scores last.
function run(home: number, away: number): ScoreEvent[] {
  const events: ScoreEvent[] = [];
  for (let i = 0; i < Math.max(home, away); i += 1) {
    if (i < home) events.push(point('home'));
    if (i < away) events.push(point('away'));
  }
  return events;
}
// A set won by one side, 25–20 or as given.
const set = (winner: Side, win = 25, lose = 20) => (winner === 'home' ? run(win, lose) : run(lose, win));

describe('rally scoring', () => {
  test('a set goes to the first to 25, two clear', () => {
    expect(scoreOf(run(25, 20), indoor)).toMatchObject({ sets: [[25, 20]], setsWon: [1, 0], current: [0, 0] });
    expect(scoreOf(run(24, 24), indoor).sets).toEqual([]);
  });

  test('at 24–24 play goes on until one side is two clear', () => {
    const events = [...run(24, 24), point('home'), point('away'), point('away'), point('away')];
    expect(scoreOf(events, indoor).sets).toEqual([[25, 27]]);
  });

  test('the deciding set is played to 15', () => {
    const events = [...set('home'), ...set('away'), ...set('home'), ...set('away'), ...run(15, 13)];
    const score = scoreOf(events, indoor);
    expect(score.sets.at(-1)).toEqual([15, 13]);
    expect(score.winner).toBe('home');
  });

  test('beach is best of three, to 21', () => {
    const score = scoreOf([...set('away', 21, 15), ...set('away', 21, 19)], beach);
    expect(score).toMatchObject({ setsWon: [0, 2], winner: 'away' });
  });

  test('undo takes back the last point that counts, across a set', () => {
    // Home, away, home, away, home: two undos take back home's third point and away's second.
    expect(scoreOf([...run(3, 2), undo(), undo()], indoor).current).toEqual([2, 1]);
    const reopened = scoreOf([...run(25, 20), undo()], indoor);
    expect(reopened).toMatchObject({ sets: [], current: [24, 20] });
  });

  test('points after the match is won do not count', () => {
    const won = [...set('home'), ...set('home'), ...set('home')];
    expect(scoreOf([...won, point('away')], indoor)).toEqual(scoreOf(won, indoor));
  });
});
