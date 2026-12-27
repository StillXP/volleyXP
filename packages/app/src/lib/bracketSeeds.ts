import { planBracket } from "../server/bracketPlan";

export interface SeededMatch {
  bracketKey: string | null;
  team1Id: string | null;
  team2Id: string | null;
}

/**
 * A stored bracket's teams in seed order, read from where they were first placed. A team's
 * own seed won't do: it is its seed in the event, and a later stage seeds teams by how
 * they got there. Null when the matches aren't laid out as a planned bracket.
 */
export function bracketSeeds(matches: SeededMatch[]): string[] | null {
  const byKey = new Map(matches.flatMap((m) => (m.bracketKey ? [[m.bracketKey, m] as const] : [])));
  const ids = new Set([...byKey.values()].flatMap((m) => [m.team1Id, m.team2Id]).filter((id) => id !== null));
  if (ids.size < 2 || ids.size > 64) return null;
  const double = [...byKey.keys()].some((key) => key.startsWith("lb-") || key === "gf-m1");
  const places = Array.from({ length: ids.size }, (_, i) => ({ id: String(i), name: "", seed: i + 1 }));
  const seeds = new Map<number, string>();
  for (const planned of planBracket(places, double ? "double" : "single")) {
    const stored = byKey.get(planned.key);
    if (!stored) return null;
    for (const [source, id] of [[planned.team1, stored.team1Id], [planned.team2, stored.team2Id]] as const) {
      if (source.kind !== "team") continue;
      if (!id) return null;
      seeds.set(Number(source.teamId), id);
    }
  }
  const order = places.map((_, i) => seeds.get(i)!);
  return new Set(order).size === ids.size ? order : null;
}
