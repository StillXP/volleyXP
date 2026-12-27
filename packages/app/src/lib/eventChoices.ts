import { addDays, daysBetween, shortDay } from "./days";

const usual = [2, 3, 4, 6];
const sizeNames: Record<number, string> = { 1: "singles", 2: "doubles", 3: "triples", 4: "quads", 6: "sixes" };

/** The team sizes to choose from, with the current one when it's unusual. */
export const teamSizeOptions = (now?: number) =>
  [...new Set([...usual, ...(now ? [now] : [])])].sort((a, b) => a - b).map((n) => ({ value: String(n), label: sizeNames[n] ? `${n} (${sizeNames[n]})` : String(n) }));

export const maxTeams = 512;
/** The team limit as typed, or null when it isn't a whole number that will do. */
export function teamLimit(typed: string): number | null {
  const n = Number(typed.trim());
  return /^\d+$/.test(typed.trim()) && n >= 2 && n <= maxTeams ? n : null;
}

interface Dates {
  startDate: string | null;
  endDate: string | null;
}
/** How many days the tournament runs, or null before it has dates. */
export const tournamentDays = (t: Dates) => (t.startDate ? daysBetween(t.startDate, t.endDate ?? t.startDate) + 1 : null);

/**
 * The days an event can start on and how many it can run. Without dates there is no first
 * day to choose. Null when the tournament is one day long, so there's nothing to choose.
 */
export function dayOptions(t: Dates, firstDay: number, days: number) {
  const span = tournamentDays(t);
  if (span === 1 && firstDay === 1 && days === 1) return null;
  const most = Math.max(days, span === null ? 7 : span - firstDay + 1);
  return {
    first: t.startDate ? Array.from({ length: Math.max(span!, firstDay) }, (_, i) => ({ value: String(i + 1), label: shortDay(addDays(t.startDate!, i)) })) : null,
    days: Array.from({ length: most }, (_, i) => ({ value: String(i + 1), label: i === 0 ? "1 day" : `${i + 1} days` })),
    tooLong: span !== null && firstDay + days - 1 > span,
  };
}
