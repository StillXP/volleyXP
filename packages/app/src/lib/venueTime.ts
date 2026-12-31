// Match times. They are stored as moments, and always read and shown on the venue's clock,
// whatever clock the person looking has.

import { addDays, daysBetween } from "./days";

const DAY = 1440;

export function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

const formats = new Map<string, Intl.DateTimeFormat>();
function formatIn(zone: string) {
  const known = formats.get(zone);
  if (known) return known;
  const made = new Intl.DateTimeFormat("en-CA", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  formats.set(zone, made);
  return made;
}

/** The day and the minutes after midnight that a clock in the zone shows. */
export function clockAt(time: Date | string, zone: string): { day: string; minute: number } {
  const parts = Object.fromEntries(formatIn(zone).formatToParts(new Date(time)).map((p) => [p.type, p.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, minute: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** The moment a clock in the zone shows this. Minutes past 24 hours are on the next day. */
export function momentAt(day: string, minute: number, zone: string): Date {
  const date = addDays(day, Math.floor(minute / DAY));
  const wanted = Date.parse(`${date}T00:00:00Z`) + (minute % DAY) * 60_000;
  // Reads the zone's clock at a guess and corrects it. The second time settles a day the clocks change.
  let guess = wanted;
  for (let i = 0; i < 2; i++) {
    const shown = clockAt(new Date(guess), zone);
    guess += wanted - (Date.parse(`${shown.day}T00:00:00Z`) + shown.minute * 60_000);
  }
  return new Date(guess);
}

/** The same time by the clock, some days later, or in another zone. */
export function sameClock(time: Date, from: string, to: string, days = 0): Date {
  const { day, minute } = clockAt(time, from);
  return momentAt(addDays(day, days), minute, to);
}

/** "9:00 AM", from minutes after midnight. Minutes past 24 hours wrap around. */
export function clockText(minute: number): string {
  const at = ((minute % DAY) + DAY) % DAY;
  const hour = Math.floor(at / 60);
  return `${((hour + 11) % 12) + 1}:${String(at % 60).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

/** Every five minutes of a day to choose from, with the time it has now if that is between two. */
export function clockOptions(...own: (number | null)[]): { value: string; label: string }[] {
  const minutes = new Set([...Array.from({ length: DAY / 5 }, (_, i) => i * 5), ...own.flatMap((m) => m ?? [])]);
  return [...minutes].sort((a, b) => a - b).map((m) => ({ value: String(m), label: clockText(m) }));
}

/** How many days after `day` a moment is, on the zone's clock. */
export const daysAfter = (day: string, time: Date, zone: string) => daysBetween(day, clockAt(time, zone).day);

/** The time zone of the device this runs on. */
export const ownTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

const nameIn = (zone: string) => new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longGeneric" }).formatToParts(0).find((p) => p.type === "timeZoneName")?.value ?? zone;

/** "Central Time" */
export const zoneName = nameIn;

let zones: { value: string; label: string }[] | undefined;
/** Every time zone, as "Central Time (Chicago)". */
export function zoneOptions(own?: string | null): { value: string; label: string }[] {
  const label = (zone: string) => `${nameIn(zone)} (${zone.split("/").at(-1)!.replace(/_/g, " ")})`;
  zones ??= Intl.supportedValuesOf("timeZone").map((zone) => ({ value: zone, label: label(zone) })).sort((a, b) => a.label.localeCompare(b.label));
  return own && !zones.some((z) => z.value === own) ? [{ value: own, label: label(own) }, ...zones] : zones;
}

/** Whether a clock in one zone shows something else than in the other just then. */
export function clocksDiffer(a: string, b: string, time = new Date()): boolean {
  const [one, two] = [clockAt(time, a), clockAt(time, b)];
  return one.day !== two.day || one.minute !== two.minute;
}
