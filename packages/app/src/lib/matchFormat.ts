import { z } from "zod";
import type { ScoringRules } from "./matchRules";

// How a match is played. Best of 1, 3, 5 or 7 ends when a team can't be caught; "2" is
// two sets that are both always played, so a pool match can end 1-1.
const sets = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(5), z.literal(7)]);
const points = z.number().int().min(1).max(99);

const setFormat = z.object({
  sets,
  pointsToWin: points,
  // The deciding set, for best of 3 or more. Left out when it is the same.
  pointsToWinLastGame: points.optional(),
});

const side = z.enum(["winners", "losers"]);

/**
 * A stage's match format. A bracket can play its losers bracket differently, and change
 * from a round on: roundsFromEnd counts back from that side's last round, 0. The grand
 * final is the winners bracket's last round.
 */
export const matchFormatInput = setFormat.extend({
  losers: setFormat.optional(),
  rounds: z
    .array(setFormat.extend({ side, roundsFromEnd: z.number().int().min(0).max(15) }))
    .max(20)
    .refine((list) => new Set(list.map((r) => `${r.side}${r.roundsFromEnd}`)).size === list.length, "Each round can change the format only once")
    .optional(),
});

export type SetFormat = z.infer<typeof setFormat>;
export type MatchFormat = z.infer<typeof matchFormatInput>;

/** A stage's format read back from its JSON column, or null to use the event's. */
export function readMatchFormat(stored: unknown): MatchFormat | null {
  return matchFormatInput.safeParse(stored).data ?? null;
}

export interface BracketPlace {
  side: "winners" | "losers";
  /** 0 is that side's last round. */
  roundsFromEnd: number;
}

/**
 * Where a match sits in its bracket, from its key ("r1-m1", "lb-r2-m1", "gf-m1") and the
 * keys of every match in the stage. Null for a match that isn't in a bracket.
 */
export function bracketPlace(key: string | null, stageKeys: (string | null)[]): BracketPlace | null {
  if (key === "gf-m1") return { side: "winners", roundsFromEnd: 0 };
  const roundOf = (k: string | null, prefix: string) => Number(k?.match(new RegExp(`^${prefix}(\\d+)-`))?.[1] ?? 0);
  const prefix = key?.startsWith("lb-") ? "lb-r" : "r";
  const round = roundOf(key, prefix);
  if (!round) return null;
  const last = Math.max(round, ...stageKeys.map((k) => roundOf(k, prefix)));
  if (prefix === "lb-r") return { side: "losers", roundsFromEnd: last - round };
  // In double elimination the grand final comes after the winners bracket's own final.
  return { side: "winners", roundsFromEnd: last - round + (stageKeys.includes("gf-m1") ? 1 : 0) };
}

/** How a match is played: its round's format, else its side's, else the stage's, else the event's. */
export function rulesFor(format: MatchFormat | null, event: ScoringRules, place: BracketPlace | null): ScoringRules {
  if (!format) return { bestOf: event.bestOf, pointsToWin: event.pointsToWin, pointsToWinLastGame: event.pointsToWinLastGame };
  // A change holds from its round until a later one, so the nearest one at or before this round.
  const round = format.rounds
    ?.filter((r) => place && r.side === place.side && r.roundsFromEnd >= place.roundsFromEnd)
    .sort((a, b) => a.roundsFromEnd - b.roundsFromEnd)[0];
  const used: SetFormat = round ?? (place?.side === "losers" ? format.losers : undefined) ?? format;
  return { bestOf: used.sets, pointsToWin: used.pointsToWin, pointsToWinLastGame: used.pointsToWinLastGame ?? null };
}

/** How many sets a stage's matches usually have. */
export const stageSets = (format: MatchFormat | null, event: ScoringRules) => format?.sets ?? event.bestOf;
