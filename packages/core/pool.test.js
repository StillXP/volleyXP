import assert from 'node:assert/strict';
import { test } from 'node:test';
import { poolSheetFinal, poolSheetRows, poolSize } from './dist/index.js';

const teams = [
  { teamId: 'dig', name: 'Dig Deep', seed: 1 },
  { teamId: 'sand', name: 'Sandstorm', seed: 5 },
  { teamId: 'block', name: 'Block Party', seed: 9 },
];
const cellOf = (rows, team, opponent) => rows.find((row) => row.teamId === team).cells.find((cell) => cell.opponentId === opponent);

test('shows a one-set match by points, from each side, and says who won', () => {
  const rows = poolSheetRows(teams, [{ matchId: 'm1', team1Id: 'dig', team2Id: 'sand', status: 'completed', sets: [[15, 21]] }]);
  assert.deepEqual(cellOf(rows, 'dig', 'sand'), { opponentId: 'sand', matchId: 'm1', outcome: 'lost', text: '15–21', label: 'Dig Deep lost to Sandstorm, 15 to 21' });
  assert.deepEqual(cellOf(rows, 'sand', 'dig'), { opponentId: 'dig', matchId: 'm1', outcome: 'won', text: '21–15', label: 'Sandstorm won against Dig Deep, 21 to 15' });
});

test('shows a longer match by sets won', () => {
  const rows = poolSheetRows(teams, [{ matchId: 'm2', team1Id: 'sand', team2Id: 'block', status: 'completed', sets: [[21, 18], [17, 21], [15, 12]] }]);
  assert.equal(cellOf(rows, 'sand', 'block').text, '2–1');
  assert.equal(cellOf(rows, 'block', 'sand').text, '1–2');
  assert.equal(cellOf(rows, 'block', 'sand').label, 'Block Party lost to Sandstorm, 1 set to 2');
});

test('shows a drawn match by its sets, and lets the pool be final', () => {
  const pair = [{ ...teams[0], destination: { label: 'Gold bracket' } }, teams[1]];
  const rows = poolSheetRows(pair, [{ matchId: 'm1', team1Id: 'dig', team2Id: 'sand', status: 'completed', sets: [[21, 15], [18, 21]] }]);
  assert.deepEqual(cellOf(rows, 'dig', 'sand'), { opponentId: 'sand', matchId: 'm1', outcome: 'drawn', text: '1–1', label: 'Dig Deep drew with Sandstorm, 1 set to 1' });
  assert.equal(poolSheetFinal(rows), true);
  assert.equal(rows[0].destination.label, 'Gold bracket');
});

test('says a forfeit in words', () => {
  const rows = poolSheetRows(teams, [{ matchId: 'm3', team1Id: 'dig', team2Id: 'block', status: 'completed', forfeitWinnerId: 'block' }]);
  assert.deepEqual([cellOf(rows, 'dig', 'block').outcome, cellOf(rows, 'dig', 'block').text], ['lost', 'Forfeit']);
  assert.equal(cellOf(rows, 'block', 'dig').label, 'Block Party won against Dig Deep by forfeit');
});

test('shows live and upcoming matches, and pairs with no match', () => {
  const rows = poolSheetRows(teams, [
    { matchId: 'm4', team1Id: 'dig', team2Id: 'sand', status: 'live', sets: [[21, 19]] },
    { matchId: 'm5', team1Id: 'sand', team2Id: 'block', status: 'upcoming', detail: 'Court 2, 2:00 PM' },
  ]);
  assert.deepEqual([cellOf(rows, 'sand', 'dig').text, cellOf(rows, 'sand', 'dig').label], ['Live 19–21', 'Sandstorm against Dig Deep, live, 19 to 21']);
  assert.deepEqual([cellOf(rows, 'block', 'sand').outcome, cellOf(rows, 'block', 'sand').text], ['upcoming', 'Court 2, 2:00 PM']);
  assert.equal(cellOf(rows, 'block', 'sand').label, 'Block Party against Sandstorm, upcoming, Court 2, 2:00 PM');
  assert.equal(cellOf(rows, 'dig', 'block').outcome, 'unscheduled');
});

test('gives each team an empty cell of its own, in the order of the teams', () => {
  const rows = poolSheetRows(teams, []);
  assert.deepEqual(rows.map((row) => row.cells.map((cell) => cell.outcome)), [
    ['self', 'unscheduled', 'unscheduled'],
    ['unscheduled', 'self', 'unscheduled'],
    ['unscheduled', 'unscheduled', 'self'],
  ]);
  assert.deepEqual(rows[0].cells[0], { opponentId: 'dig', outcome: 'self', text: '', label: '' });
});

test('lays out pools of 2 to 8 teams, every team against every other', () => {
  for (let size = 2; size <= 8; size += 1) {
    const pool = Array.from({ length: size }, (_, index) => ({ teamId: `t${index}`, name: `Team ${index + 1}`, seed: index + 1 }));
    const matches = pool.flatMap((team, index) => pool.slice(index + 1).map((other) => ({ matchId: `${team.teamId}-${other.teamId}`, team1Id: team.teamId, team2Id: other.teamId, status: 'completed', sets: [[21, 15]] })));
    const rows = poolSheetRows(pool, matches);
    assert.equal(rows.length, size);
    for (const [index, row] of rows.entries()) {
      assert.deepEqual(row.cells.map((cell) => cell.opponentId), pool.map((team) => team.teamId));
      assert.equal(row.cells[index].outcome, 'self');
      // The higher seed wins every match it plays.
      assert.equal(row.cells.filter((cell) => cell.outcome === 'won').length, size - 1 - index);
      assert.equal(row.cells.filter((cell) => cell.outcome === 'lost').length, index);
    }
  }
});

test('shows destinations only once every match has a result', () => {
  const placed = [
    { ...teams[0], destination: { label: 'Silver bracket', tone: 'info', href: '/brackets/silver' } },
    { ...teams[1], destination: { label: 'Gold bracket', tone: 'success', href: '/brackets/gold' } },
    { ...teams[2], destination: { label: 'Eliminated' } },
  ];
  const played = [
    { matchId: 'm1', team1Id: 'dig', team2Id: 'sand', status: 'completed', sets: [[15, 21]] },
    { matchId: 'm2', team1Id: 'sand', team2Id: 'block', status: 'completed', sets: [[21, 18]] },
  ];
  const partway = poolSheetRows(placed, [...played, { matchId: 'm3', team1Id: 'dig', team2Id: 'block', status: 'live', sets: [[10, 8]] }]);
  assert.equal(poolSheetFinal(partway), false);
  assert.ok(partway.every((row) => row.destination === undefined));
  const final = poolSheetRows(placed, [...played, { matchId: 'm3', team1Id: 'dig', team2Id: 'block', status: 'completed', forfeitWinnerId: 'dig' }]);
  assert.equal(poolSheetFinal(final), true);
  assert.deepEqual(final.map((row) => row.destination?.label), ['Silver bracket', 'Gold bracket', 'Eliminated']);
});

test('a pool holds 2 to 8 teams', () => {
  assert.deepEqual(poolSize, { min: 2, max: 8 });
});
