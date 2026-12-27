import { z } from "zod";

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
