import assert from 'node:assert/strict';
import { test } from 'node:test';
import { standingsRows, standingsWords } from './dist/index.js';

const team = (name, wins, losses, setsWon, setsLost, rank) => ({ teamId: name, name, wins, losses, setsWon, setsLost, ...(rank && { rank }) });

test('ranks teams in the order given, marks shared ranks and the teams that advance', () => {
  const rows = standingsRows([team('A', 3, 0, 6, 0), team('B', 2, 1, 4, 3, 2), team('C', 2, 1, 4, 3, 2), team('D', 0, 3, 0, 6)], 2);
  assert.deepEqual(rows.map((row) => [row.name, row.rank, row.tied, row.advances, row.played]), [
    ['A', 1, false, true, 3],
    ['B', 2, true, true, 3],
    ['C', 2, true, true, 3],
    ['D', 4, false, false, 3],
  ]);
});

test('writes the rank, record and set ratio as Squilp does', () => {
  const [first, second] = standingsRows([team('A', 3, 0, 6, 0), team('B', 2, 1, 5, 2)]);
  assert.equal(first.shown.setRatio.text, 'MAX');
  assert.deepEqual(second.shown.record, { text: '2–1', label: '2 wins, 1 loss' });
  assert.equal(second.shown.setRatio.text, '2.50');
  assert.deepEqual(standingsRows([team('A', 1, 0, 2, 0, 1), team('B', 1, 0, 2, 0, 1)])[0].shown.rank, { text: 'T-1st', label: 'tied for 1st' });
});

test('adds draws to the record only where matches can be drawn', () => {
  const [drawn, none] = standingsRows([{ ...team('A', 1, 0, 3, 1), draws: 1 }, team('B', 0, 1, 0, 2)]);
  assert.deepEqual(drawn.shown.record, { text: '1–0–1', label: '1 win, 0 losses, 1 draw' });
  assert.equal(drawn.played, 2);
  assert.equal(none.shown.record.text, '0–1');
});

test('sorts no sets lost above any ratio, and no sets played below', () => {
  const rows = standingsRows([team('A', 1, 0, 2, 0), team('B', 1, 1, 3, 2), team('C', 0, 0, 0, 0)]);
  assert.deepEqual(rows.map((row) => row.ratio), [Infinity, 1.5, -1]);
});

test('says how many teams reach the playoffs', () => {
  assert.equal(standingsWords.advancing(4), 'The top 4 teams reach the playoffs.');
  assert.equal(standingsWords.advancing(1), 'The top team reaches the playoffs.');
});
