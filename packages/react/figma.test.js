// The Code Connect templates, run as Dev Mode runs them, on fixed values.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const folder = new URL('figma/', import.meta.url);
const files = readdirSync(folder).filter((name) => name.endsWith('.figma.js'));
const read = (file) => readFileSync(new URL(file, folder), 'utf8');

// figma.code joins the pieces, which is enough to read the snippet.
function render(file, values, instances = {}) {
  const body = read(file).replace("import figma from 'figma'", '').replace('export default', 'return');
  const code = (strings, ...parts) => strings.reduce((text, string, index) => text + string + (parts[index] ?? ''), '');
  const value = (name) => {
    assert.ok(Object.hasOwn(values, name), `${file} reads ${name}, which the test does not set`);
    return values[name];
  };
  const instance = {
    getString: value,
    getBoolean: value,
    getEnum: (name, mapping) => {
      assert.ok(Object.hasOwn(mapping, value(name)), `${file}: ${name}=${value(name)} is not mapped`);
      return mapping[value(name)];
    },
    findInstance: (name) => (instances[name] ? { type: 'INSTANCE', getString: () => instances[name] } : { type: 'ERROR' }),
  };
  return new Function('figma', body)({ code, selectedInstance: instance }).example;
}

test('no template holds the library key, and each names a component this package exports', () => {
  const index = readFileSync(new URL('src/index.ts', import.meta.url), 'utf8');
  for (const file of files) {
    assert.match(read(file), /^\/\/ url=https:\/\/www\.figma\.com\/design\/SQUILP_LIBRARY\//, file);
    assert.match(index, new RegExp(`\\b${file.replace('.figma.js', '')}\\b`), file);
  }
});

const match = {
  Status: 'Completed', Teams: 'Known', Winner: 'Team 1', 'Third set': false, 'Show id and status': true, 'Short id': 'W1', Meta: ' ',
  'Team 1': 'Lopez/Reyes', 'Seed 1': '1', 'Team 1 set 1': '21', 'Team 1 set 2': '21', 'Team 1 set 3': '15', 'Team 1 sets won': '2',
  'Team 2': 'Fischer/Mbeki', 'Seed 2': '8', 'Team 2 set 1': '15', 'Team 2 set 2': '18', 'Team 2 set 3': '12', 'Team 2 sets won': '0',
};

test('Match card reads its scores, and leaves them out before the match', () => {
  const done = render('MatchCard.figma.js', match);
  assert.match(done, /shortId="W1"\n {2}status="completed"/);
  assert.match(done, /team1=\{\{ name: "Lopez\/Reyes", seed: 1, placeholder: false, setScores: \[21, 21\], totalSets: 2, winner: true \}\}/);
  assert.doesNotMatch(done, /location|scoreOnly/);
  const upcoming = render('MatchCard.figma.js', { ...match, Status: 'Upcoming', Winner: 'None', Meta: 'Court 2 · 12:00 PM' });
  assert.match(upcoming, /location="Court 2"\n {2}startTime="12:00 PM"/);
  assert.doesNotMatch(upcoming, /setScores/);
  assert.match(render('MatchCard.figma.js', { ...match, 'Show id and status': false }), /scoreOnly/);
});

test('Filter bar leaves out what is hidden', () => {
  const values = { showSearch: true, showCount: true, count: '12 teams', layout: 'row' };
  const names = { search: 'Search teams', season: 'Season', division: 'Division' };
  assert.match(render('FilterBar.figma.js', values, names), /searchLabel="Search teams"[^]*resultCount=\{12\}\n {2}resultText=\{\(count\) => `\$\{count\} teams`\}/);
  assert.doesNotMatch(render('FilterBar.figma.js', { ...values, showSearch: false, showCount: false }, names), /search|resultCount/);
});

test('Standings table reads advancing from its note', () => {
  const values = { caption: 'Pool A', showCaption: true, showNote: true, note: 'The top 2 teams reach the playoffs.', layout: 'table', showPlayoffs: true, showDestinations: false };
  assert.equal(render('StandingsTable.figma.js', values), '<StandingsTable caption="Pool A" teams={teams} advancing={2} />');
  assert.match(render('StandingsTable.figma.js', { ...values, note: 'The top team reaches the playoffs.' }), /advancing=\{1\}/);
  assert.equal(render('StandingsTable.figma.js', { ...values, showNote: false, showCaption: false }), '<StandingsTable caption="Pool A" teams={teams} hideCaption />');
  assert.match(render('StandingsTable.figma.js', { ...values, showPlayoffs: false, showDestinations: true }), /teams=\{teams \/\* each with destination: \{ label, tone, href \} \*\/\}/);
});

test('Pool sheet reads its caption, and hides it when asked', () => {
  const values = { caption: 'Pool A sheet', showCaption: true, layout: 'table', showDestinations: false };
  assert.equal(render('PoolSheet.figma.js', values), '<PoolSheet caption="Pool A sheet" teams={teams} matches={matches} />');
  assert.equal(render('PoolSheet.figma.js', { ...values, showCaption: false, layout: 'stacked' }), '<PoolSheet caption="Pool A sheet" teams={teams} matches={matches} hideCaption />');
  assert.match(render('PoolSheet.figma.js', { ...values, showDestinations: true }), /destination: \{ label, tone, href \}/);
});

test('Team identity leaves out its defaults', () => {
  assert.equal(render('TeamIdentity.figma.js', { name: 'Dig Deep', showDetail: false, size: 'md' }), '<TeamIdentity name="Dig Deep" />');
  assert.equal(render('TeamIdentity.figma.js', { name: 'Dig Deep', showDetail: true, detail: 'Seed 2', size: 'lg' }), '<TeamIdentity name="Dig Deep" detail="Seed 2" size="lg" />');
});

test('Stat tile and Schedule list leave out their defaults', () => {
  const tile = { label: 'Matches won', value: '9', detail: 'of 12 played', showDetail: true, change: '+3 since last week', showChange: true, tone: 'positive' };
  assert.equal(render('StatTile.figma.js', tile), `<StatTile label="Matches won" value="9" detail="of 12 played" change={{ text: "+3 since last week", tone: 'positive' }} />`);
  assert.equal(render('StatTile.figma.js', { ...tile, showDetail: false, showChange: false }), '<StatTile label="Matches won" value="9" />');
  assert.doesNotMatch(render('ScheduleList.figma.js', { tabs: 'false' }), /groupings/);
  assert.match(render('ScheduleList.figma.js', { tabs: 'true' }), /groupings=\{\['day', 'court', 'round'\]\}/);
});
