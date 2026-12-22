import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeStat } from './dist/index.js';

test('a tile reads its label and figure together', () => {
  assert.equal(describeStat({ label: 'Matches won', value: 9 }), 'Matches won: 9');
});

test('a tile reads its detail and change after the figure, by their labels when given', () => {
  assert.equal(
    describeStat({ label: 'Record', value: '7–2', valueLabel: '7 wins, 2 losses', detail: 'Pool A', change: { text: '+1', label: 'up 1 this week' } }),
    'Record: 7 wins, 2 losses, Pool A, up 1 this week',
  );
  assert.equal(describeStat({ label: 'Rank', value: '3rd', change: { text: '−2 places' } }), 'Rank: 3rd, −2 places');
});
