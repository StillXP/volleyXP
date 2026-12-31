// Gives matches a court and a start time (see src/server/schedule.ts for what goes in).
// Times are in milliseconds.

export interface PlannedMatch {
  id: string;
  poolId: string | null;
  teamIds: string[];
  /** The matches its teams come from. */
  after: string[];
}

export interface Slot {
  courtId: string;
  start: number;
}

export interface Span {
  start: number;
  end: number;
}

/** The same order, except that a match comes after the ones its teams come from. A bracket lists its final before the losers final. */
function feedersFirst(matches: PlannedMatch[]): PlannedMatch[] {
  const byId = new Map(matches.map((m) => [m.id, m]));
  const done = new Set<PlannedMatch>();
  const add = (match: PlannedMatch | undefined) => {
    if (!match || done.has(match)) return;
    for (const id of match.after) add(byId.get(id));
    done.add(match);
  };
  matches.forEach(add);
  return [...done];
}

const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;

/**
 * Each match goes on the court that is free first, in the order they are played. None starts
 * before the matches its teams come from are over, and no team is in two at once. `fixed`
 * matches stay where they are, and `busy` is when each court is taken by something else.
 */
export function planSchedule({ matches, courtIds, start, length, fixed = new Map(), busy = new Map() }: {
  /** In the order they are played. */
  matches: PlannedMatch[];
  courtIds: string[];
  start: number;
  length: number;
  fixed?: Map<string, Slot>;
  busy?: Map<string, Span[]>;
}): Map<string, Slot> {
  const placed = new Map(fixed);
  if (courtIds.length === 0) return placed;
  const courts = new Map(courtIds.map((id) => [id, [...(busy.get(id) ?? [])]]));
  const teams = new Map<string, Span[]>();
  const lastCourt = new Map<string, string>();
  const take = (match: PlannedMatch, { courtId, start: from }: Slot) => {
    const span = { start: from, end: from + length };
    courts.get(courtId)?.push(span);
    for (const team of match.teamIds) teams.set(team, [...(teams.get(team) ?? []), span]);
  };
  for (const match of matches) {
    const slot = fixed.get(match.id);
    if (slot) take(match, slot);
  }

  for (const match of feedersFirst(matches)) {
    if (fixed.has(match.id)) continue;
    const from = Math.max(start, ...match.after.flatMap((id) => (placed.has(id) ? [placed.get(id)!.start + length] : [])));
    const own = match.teamIds.flatMap((team) => teams.get(team) ?? []);
    const free = (courtId: string) => {
      const taken = [...courts.get(courtId)!, ...own];
      let at = from;
      for (let hit; (hit = taken.find((span) => overlaps(span, { start: at, end: at + length }))); ) at = hit.end;
      return at;
    };
    // A pool stays on its court when that is no later than another.
    const usual = lastCourt.get(match.poolId ?? "");
    const best = courtIds
      .map((courtId, i) => ({ courtId, start: free(courtId), i: courtId === usual ? -1 : i }))
      .reduce((a, b) => (b.start < a.start || (b.start === a.start && b.i < a.i) ? b : a));
    const slot = { courtId: best.courtId, start: best.start };
    placed.set(match.id, slot);
    if (match.poolId) lastCourt.set(match.poolId, slot.courtId);
    take(match, slot);
  }
  return placed;
}
