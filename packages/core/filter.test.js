import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activeFilters, filterAll, filterOptions, filterWords } from './dist/index.js';

const filters = [
  { key: 'season', label: 'Season', allLabel: 'All seasons', options: [{ value: '2026', label: '2026' }, { value: '2027', label: '2027' }] },
  { key: 'division', label: 'Division', options: [{ value: 'open', label: 'Open' }] },
];

test('puts the all choice first', () => {
  assert.deepEqual(filterOptions(filters[0])[0], { value: filterAll, label: 'All seasons' });
  assert.equal(filterOptions(filters[1])[0].label, 'All');
});

test('lists the filters that are on, in order, leaving out all and unknown values', () => {
  assert.deepEqual(activeFilters(filters, { division: 'open', season: '2027' }), [
    { key: 'season', filterLabel: 'Season', value: '2027', label: '2027' },
    { key: 'division', filterLabel: 'Division', value: 'open', label: 'Open' },
  ]);
  assert.deepEqual(activeFilters(filters, { season: '', division: 'gone' }), []);
});

test('counts results', () => {
  assert.equal(filterWords.results(1), '1 result');
  assert.equal(filterWords.results(0), '0 results');
});
