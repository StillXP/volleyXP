/** Names in reading order, so Court 10 comes after Court 9. */
export const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "en", { numeric: true });

/** The next names after the ones taken: "Court 7" and "Court 8" when there are six. */
export function nextCourtNames(taken: string[], prefix: string, count: number) {
  const numbers = taken.filter((name) => name.startsWith(`${prefix} `)).map((name) => Number(name.slice(prefix.length + 1)));
  const last = Math.max(0, ...numbers.filter(Number.isInteger));
  return Array.from({ length: count }, (_, i) => `${prefix} ${last + i + 1}`);
}

/** "Court 5", "Court 5 and Court 6", "A, B and C" */
export const listOf = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** "Courts 1 to 4", "Court 5 and Court 6" or "8 courts", for a small space. */
export function courtsText(names: string[]) {
  const numbers = names.map((n) => Number(/^Court (\d+)$/.exec(n)?.[1] ?? NaN));
  if (names.length > 2 && numbers.every((n, i) => n === numbers[0]! + i)) return `Courts ${numbers[0]} to ${numbers.at(-1)}`;
  return names.length > 2 ? countCourts(names.length) : listOf(names);
}

export const countCourts = (n: number) => `${n} ${n === 1 ? "court" : "courts"}`;

export const surfaces = [
  { value: "sand", label: "Sand" },
  { value: "grass", label: "Grass" },
  { value: "hardwood", label: "Hardwood" },
];
export const surfaceLabel = (surface: string) => surfaces.find((s) => s.value === surface.toLowerCase())?.label ?? surface;

export interface CourtUse {
  name: string;
  firstDay: number;
  days: number;
  courtIds: string[];
}

/** The days on which a court is used by more than one event, with those courts' ids. */
export function sharedCourts(events: CourtUse[]): { day: number; courtIds: string[] }[] {
  const use = new Map<number, Map<string, number>>();
  for (const e of events) {
    for (let day = e.firstDay; day < e.firstDay + e.days; day++) {
      const courts = use.get(day) ?? new Map<string, number>();
      for (const id of e.courtIds) courts.set(id, (courts.get(id) ?? 0) + 1);
      use.set(day, courts);
    }
  }
  return [...use]
    .map(([day, courts]) => ({ day, courtIds: [...courts].filter(([, events]) => events > 1).map(([id]) => id) }))
    .filter((d) => d.courtIds.length > 0)
    .sort((a, b) => a.day - b.day);
}
