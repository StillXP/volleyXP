// Fills a VolleyXP site with sample tournaments, through its own API, so nothing goes in
// that the app would not allow.
//
//   pnpm mock              add them to http://localhost:3000
//   pnpm mock --remove     take them away again
//
// Another site needs VOLLEYXP_URL, MOCK_EMAIL and MOCK_PASSWORD, and --yes. The account is
// made if there is none. Only tournaments with a name from the list below and the marker in
// their description are ever removed, so an account's real ones are safe.

const site = new URL(process.env.VOLLEYXP_URL ?? 'http://localhost:3000').origin;
const local = ['localhost', '127.0.0.1'].includes(new URL(site).hostname);
const remove = process.argv.includes('--remove');
const email = process.env.MOCK_EMAIL ?? (local ? 'mock-organizer@example.com' : undefined);
const password = process.env.MOCK_PASSWORD ?? (local ? 'mock-organizer-1' : undefined);
const marker = 'This is a sample tournament.';

if (!local && !(email && password && process.argv.includes('--yes'))) {
  console.error(`${site} is not on this computer. Set MOCK_EMAIL and MOCK_PASSWORD, and add --yes to change it.`);
  process.exit(1);
}

const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
const headers = { 'content-type': 'application/json', origin: site };

async function account() {
  const post = (path, body) => fetch(`${site}/api/auth/${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  let response = await post('sign-in/email', { email, password });
  if (!response.ok && !remove) response = await post('sign-up/email', { email, password, firstName: 'Jordan', lastName: 'Avery', name: 'Jordan Avery' });
  if (!response.ok) throw new Error(`Couldn’t sign in as the sample organizer (${response.status}).`);
  headers.cookie = response.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ');
}

async function answer(name, response) {
  const body = await response.json();
  if (body.error) throw new Error(`${name}: ${body.error.message}`);
  return body.result.data;
}
const change = async (name, input) => answer(name, await fetch(`${site}/api/trpc/${name}`, { method: 'POST', headers, body: JSON.stringify(input) }));
const read = async (name, input) => answer(name, await fetch(`${site}/api/trpc/${name}${input ? `?input=${encodeURIComponent(JSON.stringify(input))}` : ''}`, { headers }));

const day = (offset) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
};

// Formats. A match to one set, or best of three with a short last one.
const one = (points) => ({ sets: 1, pointsToWin: points });
const three = { sets: 3, pointsToWin: 21, pointsToWinLastGame: 15 };
const single = [{ key: 'b', name: 'Bracket', type: 'SINGLE_ELIM', matchFormat: three }];
const double = [{ key: 'b', name: 'Bracket', type: 'DOUBLE_ELIM', matchFormat: { ...three, losers: one(28) } }];
const robin = (poolSize) => [{ key: 'p', name: 'Pools', type: 'ROUND_ROBIN', poolSize, matchFormat: one(21) }];
const poolsThen = (poolSize, through) => [
  { key: 'p', name: 'Pools', type: 'ROUND_ROBIN', poolSize, matchFormat: { sets: 2, pointsToWin: 21 }, next: Array.from({ length: through }, (_, i) => ({ place: i + 1, to: 'b' })) },
  { key: 'b', name: 'Playoffs', type: 'SINGLE_ELIM', matchFormat: three },
];
const goldSilver = [
  { key: 'p', name: 'Pools', type: 'ROUND_ROBIN', poolSize: 4, matchFormat: { sets: 2, pointsToWin: 21 }, next: [{ place: 1, to: 'g' }, { place: 2, to: 'g' }, { place: 3, to: 's' }, { place: 4, to: 's' }] },
  { key: 'g', name: 'Gold bracket', type: 'DOUBLE_ELIM', matchFormat: { ...three, losers: one(28) } },
  { key: 's', name: 'Silver bracket', type: 'SINGLE_ELIM', matchFormat: one(28) },
];
const prizes = (...amounts) => amounts.map((amount, i) => ({ place: i + 1, amount }));

const pairs = ['Alvarez/Kim', 'Novak/Bell', 'Park/Diaz', 'Moore/Costa', 'Tran/Silva', 'Reed/Sato', 'Yang/Flores', 'Hall/Nguyen', 'Brooks/Lund', 'Cole/Meyer', 'Webb/Ortega', 'Price/Aoki', 'Quinn/Baptiste', 'Fischer/Mbeki', 'Lopez/Reyes', 'Okafor/Lind', 'Shah/Romero', 'Dunn/Petrov', 'Garcia/Holm', 'Ito/Vance', 'Santos/Webber', 'Nash/Iyer', 'Cruz/Hansen', 'Bauer/Adeyemi', 'Lang/Torres', 'Katz/Moreno', 'Ryan/Osei', 'Pham/Doyle', 'Ricci/Stone', 'Vega/Larsen', 'Boyd/Chandra', 'Hayes/Souza'];
const squads = ['High Tide', 'Net Gains', 'Boardwalk', 'Sand Dollars', 'Side Out', 'Salt & Spike', 'Roll Shots', 'Golden Hour', 'Free Ball', 'Dig Dug', 'Set Point', 'Beach Please', 'Kiss My Ace', 'Block Party', 'Hot Sand', 'Low Tide', 'Pancake House', 'Notorious D.I.G.', 'Setting Suns', 'The Overpasses of Greater Santa Monica', 'Sets on the Beach', 'Joust Kidding', 'Cut Shots', 'Shank You'];

const venues = [
  { name: 'Ocean Beach Courts', address: '120 Shoreline Dr', notes: 'Parking is free before 9:00 AM in the north lot.', courts: 8, surface: 'Sand' },
  { name: 'Lakefront Park', address: '40 Lake Shore Rd', notes: 'Restrooms and water are beside court 1.', courts: 12, surface: 'Sand' },
  { name: 'Riverside Sports Hall', address: '88 Mill St', notes: 'Indoor shoes only, please.', courts: 4, surface: 'Wood' },
  { name: 'Greenway Fields', address: '7 Orchard Ln', courts: 6, surface: 'Grass' },
];

// teams: how many sign up. play: "all", how many matches to leave in the last stages, or
// nothing. open: registration is open. draft: not published.
const tournaments = [
  // Live
  { name: 'Shoreline Sand Series', venue: 0, first: 0, last: 1, streams: 2, events: [
    { name: 'Coed Quads', teamSize: 4, entryCap: 16, stages: goldSilver, payouts: prizes(500, 250, 100), names: squads, teams: 16, play: 2 },
    { name: 'Women’s Open', teamSize: 2, entryCap: 16, stages: double, payouts: prizes(800, 400), names: pairs, teams: 16, play: 9 },
    { name: 'Men’s Open', teamSize: 2, entryCap: 32, stages: double, payouts: prizes(800, 400), names: pairs, teams: 32, play: 30, firstDay: 2 },
  ] },
  { name: 'Riverside Indoor Sixes', venue: 2, first: 0, last: 0, streams: 1, events: [
    { name: 'Coed Sixes', teamSize: 6, entryCap: 16, stages: poolsThen(8, 4), names: squads, teams: 16, play: 60 },
  ] },
  // Coming up
  { name: 'Sunrise Doubles', venue: 0, first: 12, last: 12, events: [
    { name: 'Women’s Doubles', teamSize: 2, entryCap: 16, stages: double, payouts: prizes(300, 150), names: pairs, teams: 14, open: true },
    { name: 'Men’s Doubles', teamSize: 2, entryCap: 16, stages: double, payouts: prizes(300, 150), names: pairs, teams: 16, open: true },
  ] },
  { name: 'Lakefront Triples', venue: 1, first: 26, last: 27, events: [
    { name: 'Coed Triples', teamSize: 3, entryCap: 24, stages: poolsThen(4, 2), names: squads, teams: 9, open: true },
    { name: 'Juniors', teamSize: 3, entryCap: 12, stages: robin(4), names: squads, teams: 0, open: true },
  ] },
  { name: 'Greenway Grass Classic', venue: 3, first: 75, last: 76, events: [
    { name: 'Coed Quads', teamSize: 4, stages: poolsThen(5, 2), names: squads, teams: 3, open: true },
    { name: 'Women’s Triples', teamSize: 3, entryCap: 12, stages: single, names: squads, teams: 0 },
  ] },
  { name: 'Lakefront Open and Community Weekend', venue: 1, first: 150, last: 152, events: [
    { name: 'Men’s Open', teamSize: 2, entryCap: 32, stages: double, payouts: prizes(2000, 1000, 500), names: pairs, teams: 0 },
    { name: 'Women’s Open', teamSize: 2, entryCap: 32, stages: double, payouts: prizes(2000, 1000, 500), names: pairs, teams: 0 },
    { name: 'Coed Sixes', teamSize: 6, entryCap: 16, stages: goldSilver, names: squads, teams: 0 },
  ] },
  // Past
  { name: 'Harbor Nights Finals', venue: 0, first: -9, last: -9, streams: 1, events: [
    { name: 'Coed Quads', teamSize: 4, entryCap: 8, stages: double, payouts: prizes(200), names: squads, teams: 8, play: 'all' },
  ] },
  { name: 'Riverside Sixes Cup', venue: 2, first: -33, last: -33, events: [
    { name: 'Coed Sixes', teamSize: 6, entryCap: 12, stages: poolsThen(6, 2), names: squads, teams: 12, play: 'all' },
  ] },
  { name: 'Orchard Triples', venue: 3, first: -80, last: -79, events: [
    { name: 'Women’s Triples', teamSize: 3, entryCap: 8, stages: single, names: squads, teams: 8, play: 'all' },
    { name: 'Men’s Triples', teamSize: 3, entryCap: 8, stages: single, names: squads.slice(8), teams: 7, play: 'all' },
  ] },
  { name: 'Lakefront Masters', venue: 1, first: -116, last: -114, events: [
    { name: 'Women’s Open', teamSize: 2, entryCap: 16, stages: double, payouts: prizes(1000, 500, 250), names: pairs, teams: 16, play: 'all' },
    { name: 'Men’s Open', teamSize: 2, entryCap: 16, stages: single, payouts: prizes(1000, 500, 250), names: pairs.slice(16), teams: 16, play: 'all' },
  ] },
  // A draft, which only its organizer sees
  { name: 'Coed Fours League', venue: 3, first: 190, last: 191, events: [
    { name: 'Coed Fours', teamSize: 4, stages: robin(6), names: squads, teams: 0, draft: true },
  ] },
];

/** A believable score: better seeds usually win, and every score is the same on each run. */
let turn = 0;
const chance = () => {
  turn = (turn * 1103515245 + 12345) % 2147483648;
  return turn / 2147483648;
};
function setsFor(match) {
  const { bestOf, pointsToWin, pointsToWinLastGame } = match.rules;
  const better = (match.team1.seed ?? 99) <= (match.team2.seed ?? 99);
  const firstWins = chance() < 0.8 ? better : !better;
  const won = (points, byFirst) => {
    const lost = Math.max(5, points - 2 - Math.floor(chance() * 9));
    return byFirst ? { team1Score: points, team2Score: lost } : { team1Score: lost, team2Score: points };
  };
  if (bestOf === 1) return [won(pointsToWin, firstWins)];
  // Two sets are both played, so they can be split.
  if (bestOf === 2 && chance() < 0.25) return [won(pointsToWin, firstWins), won(pointsToWin, !firstWins)];
  if (bestOf === 2 || chance() < 0.65) return [won(pointsToWin, firstWins), won(pointsToWin, firstWins)];
  return [won(pointsToWin, firstWins), won(pointsToWin, !firstWins), won(pointsToWinLastGame ?? pointsToWin, firstWins)];
}

const ready = (match) => match.status !== 'COMPLETED' && match.team1Id && match.team2Id;
const unfinished = (matches) => matches.filter((match) => match.status !== 'COMPLETED').length;

/** Plays an event's stages in order, stopping when one has "leave" matches left. */
async function play(eventId, leave) {
  const { stages } = await read('event.getFormat', { eventId });
  const { courts } = await read('event.getManaged', { id: eventId });
  for (const [i, { key: stageId, name }] of stages.entries()) {
    // The first stage starts at 9:00 AM and the ones after it at 1:00 PM.
    await change('stage.saveDetails', { stageId, name, courtIds: courts.map((court) => court.id), schedule: { start: i === 0 ? 540 : 780, minutes: 45 }, timeZone });
    const { teams } = await read('stage.incoming', { stageId });
    if (!teams.length) return;
    await change('stage.fill', { stageId, teamIds: teams.map((team) => team.teamId) });
    let { matches } = await read('stage.getManaged', { stageId });
    const last = stageId === stages.at(-1).key || matches.length > leave * 2;
    const keep = leave === 0 ? 0 : last ? leave : 0;
    while (unfinished(matches) > keep) {
      const next = matches.find(ready);
      if (!next) break;
      await change('match.setScore', { matchId: next.id, sets: setsFor(next), from: [] });
      ({ matches } = await read('stage.getManaged', { stageId }));
    }
    if (keep > 0) {
      const now = matches.filter(ready).slice(0, 2);
      for (const [i, match] of now.entries()) await change('match.setScore', { matchId: match.id, sets: [{ team1Score: 12 - i * 5, team2Score: 9 }], from: [] });
      return;
    }
  }
}

/** The account's sample tournaments. */
async function existing() {
  const { running, past } = await read('tournament.getMine');
  const named = [...running, ...past].filter(({ name }) => tournaments.some((t) => t.name === name));
  const found = [];
  for (const { id, name } of named) {
    const { description } = await read('tournament.getManaged', { id });
    if (description?.includes(marker)) found.push({ id, name });
  }
  return found;
}

async function removeAll() {
  const found = await existing();
  for (const { id, name } of found) {
    await change('tournament.delete', { id });
    console.log(`Removed ${name}`);
  }
  // Only venues that were made here and that no tournament uses any more.
  for (const venue of await read('location.listMine')) {
    if (!venues.some(({ name, address }) => name === venue.name && address === venue.address)) continue;
    await change('location.delete', { id: venue.id }).catch(() => console.log(`Kept ${venue.name}, which something still uses`));
  }
  console.log(`${found.length} sample tournaments removed from ${site}`);
}

async function addAll() {
  const already = await existing();
  if (already.length > 0) throw new Error(`${site} has ${already.length} sample tournaments already. Run it with --remove first.`);
  const places = [];
  for (const { name, address, notes } of venues) places.push(await change('location.create', { name, address, timeZone, ...(notes && { notes }) }));
  const withCourts = new Set();
  for (const t of tournaments) {
    const venue = venues[t.venue];
    const { id } = await change('tournament.create', {
      name: t.name,
      startDate: day(t.first),
      endDate: day(t.last),
      locationId: places[t.venue].id,
      description: `${marker}\n\n# What to bring\n- Water, and something for the shade\n- Your own warm-up ball; game balls are provided`,
    });
    // The venue's courts are made with its first tournament, and later ones start with them.
    if (!withCourts.has(t.venue)) await change('tournament.addCourts', { id, count: venue.courts, name: 'Court', surface: venue.surface });
    withCourts.add(t.venue);
    if (t.streams) {
      const streams = ['https://www.youtube.com/', 'https://www.twitch.tv/'].slice(0, t.streams).map((url, i) => ({ name: `Court ${i + 1}`, url }));
      await change('tournament.setStreams', { id, streams });
    }
    for (const { names, teams, play: left, open, draft, ...event } of t.events) {
      const { id: eventId } = await change('event.create', { tournamentId: id, ...event });
      if (!draft) await change('event.setPublished', { id: eventId, published: true });
      if (open) await change('event.setRegistration', { id: eventId, open: true });
      for (const name of names.slice(0, teams)) await change('team.create', { eventId, name });
      if (left !== undefined) await play(eventId, left === 'all' ? 0 : left);
    }
    console.log(`Added ${t.name}`);
  }
  console.log(`${tournaments.length} sample tournaments added to ${site}, run by ${email}`);
}

try {
  await account();
  await (remove ? removeAll() : addAll());
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
