// Days with no time of day, as "YYYY-MM-DD". They are stored as midnight UTC, so they are
// always read and shown in UTC: in local time, midnight UTC is the day before in America.

const at = (day: string) => new Date(`${day}T00:00:00Z`);

export const toDay = (date: Date | string) => new Date(date).toISOString().slice(0, 10);
export const fromDay = (day: string) => at(day);

export const addDays = (day: string, days: number) => {
  const date = at(day);
  date.setUTCDate(date.getUTCDate() + days);
  return toDay(date);
};

/** Days from one to another: 0 for the same day. */
export const daysBetween = (from: string, to: string) => Math.round((at(to).getTime() - at(from).getTime()) / 86_400_000);

const show = (day: string, options: Intl.DateTimeFormatOptions) => at(day).toLocaleDateString("en-US", { timeZone: "UTC", ...options });

/** "Sat, Jun 19" */
export const shortDay = (day: string) => show(day, { weekday: "short", month: "short", day: "numeric" });

/** "Jun 18, 2027", "Jun 18 to 20, 2027", "Jun 30 to Jul 2, 2027" or "Dec 31, 2027 to Jan 1, 2028" */
export function dayRange(first: string, last: string | null) {
  const full = (day: string) => show(day, { month: "short", day: "numeric", year: "numeric" });
  if (!last || last === first) return full(first);
  if (first.slice(0, 4) !== last.slice(0, 4)) return `${full(first)} to ${full(last)}`;
  const start = show(first, { month: "short", day: "numeric" });
  const end = first.slice(0, 7) === last.slice(0, 7) ? show(last, { day: "numeric" }) : show(last, { month: "short", day: "numeric" });
  return `${start} to ${end}, ${last.slice(0, 4)}`;
}
