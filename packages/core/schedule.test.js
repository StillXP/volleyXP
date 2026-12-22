import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scheduleGroups } from './dist/index.js';

const zone = { venueTimeZone: 'America/Chicago', viewerTimeZone: 'America/Chicago', locale: 'en-US' };
const matches = [
  { matchId: 'm3', team1: 'Sandstorm', team2: 'Ace Ventura', start: '2026-03-15T14:00:00Z', court: 'Court 10', round: 'Pool B', status: 'upcoming' },
  { matchId: 'm1', team1: 'Dig Deep', team2: 'Net Gains VC', start: '2026-03-14T15:00:00Z', court: 'Court 2', round: 'Pool A', status: 'completed', result: '2–0' },
  { matchId: 'm2', team1: 'Block Party', team2: 'Sandstorm', start: '2026-03-14T16:00:00Z', court: 'Court 10', round: 'Pool A', status: 'live' },
  { matchId: 'm4', team1: 'Winner of m1', team2: 'Winner of m2', start: '2026-03-15T18:00:00Z', status: 'upcoming' },
];

test('groups by day at the venue, in time order', () => {
  const groups = scheduleGroups(matches, 'day', zone);
  assert.deepEqual(groups.map((group) => [group.title, group.rows.map((row) => row.match.matchId)]), [
    ['Sat, Mar 14, 2026', ['m1', 'm2']],
    ['Sun, Mar 15, 2026', ['m3', 'm4']],
  ]);
  assert.equal(groups[0].rows[0].title, 'Dig Deep vs Net Gains VC');
  assert.equal(groups[0].rows[0].description, '10:00 AM · Court 2 · Pool A');
  assert.deepEqual(groups[0].rows[0].badge, { text: '2–0', tone: 'neutral' });
  assert.deepEqual(groups[0].rows[1].badge, { text: 'Live', tone: 'live' });
  assert.equal(groups[1].rows[0].badge, undefined);
});

test('groups by court in natural order, with unassigned matches last', () => {
  const groups = scheduleGroups(matches, 'court', zone);
  assert.deepEqual(groups.map((group) => group.title), ['Court 2', 'Court 10', 'Court to be decided']);
  assert.equal(groups[1].rows[0].description, '11:00 AM · Pool A');
  assert.equal(groups[0].rows[0].description, '10:00 AM · Pool A');
});

test('groups by round in time order', () => {
  assert.deepEqual(scheduleGroups(matches, 'round', zone).map((group) => group.title), ['Pool A', 'Pool B', 'Other matches']);
});
