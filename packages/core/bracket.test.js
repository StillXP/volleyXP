import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bracketMove, bracketView, describeMatch, getSeedOrder, matchPaths, ordinal, videoText } from './dist/index.js';

const teams = (count) => Array.from({ length: count }, (_, index) => ({ id: `t${index + 1}`, name: `Team ${index + 1}`, seed: index + 1 }));

test('the model seeds as it did in VolleyXP', () => {
  assert.deepEqual(getSeedOrder(8), [1, 8, 4, 5, 2, 7, 3, 6]);
});

test('a single elimination bracket of 8 has 3 rounds that join in pairs', () => {
  const view = bracketView(teams(8));
  assert.deepEqual(view.rounds.map((round) => [round.name, round.slots.length, round.joins]), [
    ['Quarterfinal', 4, 'pairs'],
    ['Semifinal', 2, 'pairs'],
    ['Final', 1, 'none'],
  ]);
  assert.equal(view.sections.length, 1);
  assert.equal(view.matches['r3-m1'].level, 1);
  assert.equal(view.matches['r1-m1'].level, 3);
  assert.deepEqual(view.matches['r2-m1'].feeders, ['r1-m1', 'r1-m2']);
});

test('byes keep their place but are not matches', () => {
  const view = bracketView(teams(6));
  assert.deepEqual(view.rounds[0].slots, [null, 'r1-m2', null, 'r1-m4']);
  assert.equal(view.matches['r1-m1'], undefined);
  assert.equal(view.matches['r2-m1'].team1.name, 'Team 1');
});

test('results fill in winners, scores, places and placeholders', () => {
  const view = bracketView(teams(4), [
    { matchId: 'r1-m1', status: 'completed', winnerId: 't1', team1Score: { setScores: [21, 21], totalSets: 2 }, team2Score: { setScores: [15, 18], totalSets: 0 } },
  ]);
  const semi = view.matches['r1-m1'];
  assert.equal(semi.team1.winner, true);
  assert.equal(semi.winnerPath.destination, 'Final - W3');
  assert.equal(semi.loserPath.destination, '3rd');
  assert.equal(view.matches['r2-m1'].team1.name, 'Team 1');
  assert.equal(view.matches['r2-m1'].team2.name, 'Winner of Semifinal - W2');
  assert.equal(view.matches['r2-m1'].team2.placeholder, true);
  assert.equal(semi.description, 'Semifinal - W1: Team 1 against Team 4, Completed, 2 to 0 in sets, won by Team 1');
});

test('double elimination has winners, losers and a grand final', () => {
  const view = bracketView(teams(8), [], 'double');
  assert.deepEqual(view.sections.map((section) => section.section), ['winners', 'losers']);
  // The grand final ends the winners' row, joined straight to the winners final.
  assert.deepEqual(view.rounds.filter((round) => round.section === 'winners').map((round) => [round.name, round.joins]).slice(-2), [['Winners Final', 'straight'], ['Grand final', 'none']]);
  assert.equal(view.matches['gf-m1'].section, 'Grand final');
  assert.equal(view.matches['lb-r1-m1'].section, 'Losers bracket');
  assert.equal(view.matches['r1-m1'].loserPath.matchId, 'lb-r1-m1');
  assert.equal(view.matches['r3-m1'].winnerPath.matchId, 'gf-m1');
  assert.equal(view.matches['gf-m1'].loserPath.destination, '2nd');
  assert.deepEqual(view.rounds.filter((round) => round.section === 'losers').map((round) => round.joins), ['straight', 'pairs', 'straight', 'none']);
});

test('arrow keys follow the drawing', () => {
  const view = bracketView(teams(8));
  assert.equal(bracketMove(view, 'r1-m1', 'ArrowDown'), 'r1-m2');
  assert.equal(bracketMove(view, 'r1-m1', 'ArrowUp'), undefined);
  assert.equal(bracketMove(view, 'r1-m2', 'ArrowRight'), 'r2-m1');
  assert.equal(bracketMove(view, 'r2-m1', 'ArrowLeft'), 'r1-m1');
  assert.equal(bracketMove(view, 'r3-m1', 'ArrowRight'), undefined);
  assert.equal(bracketMove(view, 'r2-m2', 'Home'), 'r1-m1');
  assert.equal(bracketMove(view, 'r1-m1', 'End'), 'r3-m1');
});

test('words', () => {
  assert.deepEqual([1, 2, 3, 4, 9, 11, 12, 13, 21, 22].map(ordinal), ['1st', '2nd', '3rd', '4th', '9th', '11th', '12th', '13th', '21st', '22nd']);
  const side = (name) => ({ name, placeholder: false, winner: false });
  assert.equal(describeMatch('Final - W7', { status: 'upcoming', team1: side('A'), team2: side('B'), location: 'Court 2', startTime: '12:00 PM' }), 'Final - W7: A against B, Upcoming, Court 2, 12:00 PM');
});

test('paths read as VolleyXP wrote them, and each team keeps the matches it won', () => {
  const view = bracketView(teams(4), [
    { matchId: 'r1-m1', status: 'completed', winnerId: 't1', team1Score: { setScores: [21, 21], totalSets: 2 }, team2Score: { setScores: [15, 18], totalSets: 0 } },
  ]);
  const before = matchPaths(view.matches['r1-m2']);
  assert.deepEqual([before.winner.label, before.winner.tone, before.loser.label, before.loser.tone], ['Winner advances to', 'neutral', 'Loser places', 'neutral']);
  const after = matchPaths(view.matches['r1-m1']);
  assert.deepEqual([after.winner.label, after.winner.tone, after.loser.label, after.loser.tone], ['Team 1 advance to', 'win', 'Team 4 place', 'loss']);
  assert.equal(matchPaths(view.matches['r2-m1']).winner.label, 'Winner places');
  assert.deepEqual(view.wins, { t1: ['r1-m1'] });
  assert.deepEqual([videoText('live', 'https://x'), videoText('completed', 'https://x'), videoText('upcoming', undefined)], ['Watch live', 'Watch replay', 'Video unavailable']);
});

test('a team that skips a bye is awaited from the match it really comes from', () => {
  // With 11 teams, the first losers match is between the losers of W1 and W4: the round before it is a bye.
  const { team1, team2 } = Object.values(bracketView(teams(11), [], 'double').matches).find((match) => match.shortId === 'L1');
  assert.deepEqual([team1.name, team2.name].map((name) => name.replace(/ of .* - /, ' of ')), ['Loser of W1', 'Loser of W4']);
});
