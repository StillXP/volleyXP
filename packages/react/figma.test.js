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
  const reader = (set) => {
    const value = (name) => {
      assert.ok(Object.hasOwn(set, name), `${file} reads ${name}, which the test does not set`);
      return set[name];
    };
    return {
      type: 'INSTANCE',
      getString: value,
      getBoolean: value,
      getEnum: (name, mapping) => {
        assert.ok(Object.hasOwn(mapping, value(name)), `${file}: ${name}=${value(name)} is not mapped`);
        return mapping[value(name)];
      },
    };
  };
  // A nested instance is its label, or all of its values.
  const nested = (found) => (typeof found === 'string' ? { type: 'INSTANCE', getString: () => found } : reader(found));
  const instance = { ...reader(values), findInstance: (name) => (instances[name] ? nested(instances[name]) : { type: 'ERROR' }) };
  return new Function('figma', body)({ code, selectedInstance: instance }).example;
}

test('no template holds the library key, and each names a component this package exports', () => {
  const index = readFileSync(new URL('src/index.ts', import.meta.url), 'utf8');
  for (const file of files) {
    assert.match(read(file), /^\/\/ url=https:\/\/www\.figma\.com\/design\/SQUILP_LIBRARY\//, file);
    assert.match(index, new RegExp(`\\b${file.replace('.figma.js', '')}\\b`), file);
  }
});

const match = { Status: 'Completed', 'Show title': false, Title: 'Men’s · Winners semifinal', 'Show id and status': true, 'Short id': 'W1', Meta: ' ' };
const teams = {
  'Team 1': { State: 'Won', Name: 'Lopez/Reyes', Seed: '1', 'Set 1': '21', 'Set 2': '21', 'Set 3': '15', 'Sets won': '2', 'Third set': false },
  'Team 2': { State: 'Lost', Name: 'Fischer/Mbeki', Seed: '8', 'Set 1': '15', 'Set 2': '18', 'Set 3': '12', 'Sets won': '0', 'Third set': false },
};
const withTeams = (first, second) => ({ 'Team 1': { ...teams['Team 1'], ...first }, 'Team 2': { ...teams['Team 2'], ...second } });

test('Match card reads each team’s scores, and leaves them out before the match', () => {
  const done = render('MatchCard.figma.js', match, teams);
  assert.match(done, /shortId="W1"\n {2}status="completed"/);
  assert.match(done, /team1=\{\{ name: "Lopez\/Reyes", seed: 1, placeholder: false, setScores: \[21, 21\], totalSets: 2, winner: true \}\}/);
  assert.match(done, /team2=\{\{ name: "Fischer\/Mbeki", seed: 8, placeholder: false, setScores: \[15, 18\], totalSets: 0, winner: false \}\}/);
  assert.doesNotMatch(done, /title=|location|scoreOnly/);
  const upcoming = render('MatchCard.figma.js', { ...match, Status: 'Upcoming', Meta: 'Court 2 · 12:00 PM' }, withTeams({ State: 'Known' }, { State: 'Known' }));
  assert.match(upcoming, /location="Court 2"\n {2}startTime="12:00 PM"/);
  assert.doesNotMatch(upcoming, /setScores|winner: true/);
  assert.match(render('MatchCard.figma.js', { ...match, 'Show id and status': false }, teams), /scoreOnly/);
});

test('Match card shows its title when Figma does, except with scoreOnly', () => {
  assert.match(render('MatchCard.figma.js', { ...match, 'Show title': true }, teams), /^<MatchCard\n {2}title="Men’s · Winners semifinal"\n {2}shortId="W1"/);
  assert.doesNotMatch(render('MatchCard.figma.js', { ...match, 'Show title': true, 'Show id and status': false }, teams), /title=/);
});

test('Match card shows one team known while the other is awaited', () => {
  const upcoming = render('MatchCard.figma.js', { ...match, Status: 'Upcoming' }, withTeams({ State: 'Awaited', Name: 'Winner of L5' }, { State: 'Known', Name: 'Shaw/Kent', Seed: '6' }));
  assert.match(upcoming, /team1=\{\{ name: "Winner of L5", placeholder: true, winner: false \}\}/);
  assert.match(upcoming, /team2=\{\{ name: "Shaw\/Kent", seed: 6, placeholder: false, winner: false \}\}/);
});

test('Match card reads a third set, and leaves out a set still to come', () => {
  const three = render('MatchCard.figma.js', match, withTeams({ State: 'Lost', 'Third set': true }, { State: 'Won', 'Third set': true }));
  assert.match(three, /setScores: \[21, 21, 15\], totalSets: 2, winner: false/);
  assert.match(three, /setScores: \[15, 18, 12\], totalSets: 0, winner: true/);
  const live = render('MatchCard.figma.js', { ...match, Status: 'Live', Meta: 'Court 4' }, withTeams({ State: 'Playing', 'Set 1': '14', 'Set 2': ' ', 'Sets won': '0' }, { State: 'Playing', 'Set 1': '12', 'Set 2': ' ' }));
  assert.match(live, /setScores: \[14\], totalSets: 0, winner: false/);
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

test('Site header shows the account only when signed in', () => {
  assert.equal(render('SiteHeader.figma.js', { signedIn: 'false' }), '<SiteHeader places={places} value={place} signInHref="/sign-in" onNavigate={navigate} />');
  assert.match(render('SiteHeader.figma.js', { signedIn: 'true' }), /value=\{place\} account=\{\{ name, href \}\}/);
});

test('Stat tile and Schedule list leave out their defaults', () => {
  const tile = { label: 'Matches won', value: '9', detail: 'of 12 played', showDetail: true, change: '+3 since last week', showChange: true, tone: 'positive' };
  assert.equal(render('StatTile.figma.js', tile), `<StatTile label="Matches won" value="9" detail="of 12 played" change={{ text: "+3 since last week", tone: 'positive' }} />`);
  assert.equal(render('StatTile.figma.js', { ...tile, showDetail: false, showChange: false }), '<StatTile label="Matches won" value="9" />');
  assert.doesNotMatch(render('ScheduleList.figma.js', { tabs: 'false' }), /groupings/);
  assert.match(render('ScheduleList.figma.js', { tabs: 'true' }), /groupings=\{\['day', 'court', 'round'\]\}/);
});
