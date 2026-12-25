import { z } from "zod";

// One prize: what each team that finishes in a place wins. Amounts are whole US dollars.
// Teams that tie for a place each win its full amount, so a place is listed once.
const payout = z.object({
  place: z.number().int().min(1),
  amount: z.number().int().min(1),
  // What to call the place, such as "1st Place". Optional.
  label: z.string().trim().min(1).max(40).optional(),
});

export type Payout = z.infer<typeof payout>;

/** An event's prizes as an organizer sends them, returned in place order. */
export const payoutsInput = z
  .array(payout)
  // The most teams a bracket holds.
  .max(64)
  .refine((list) => new Set(list.map((p) => p.place)).size === list.length, "Each place can have only one prize")
  .transform((list) => [...list].sort((a, b) => a.place - b.place));

/**
 * Prizes read back from the database's JSON column, or an empty list when there are none.
 * Anything malformed also reads as none, so one bad row can't break a public page.
 */
export function readPayouts(stored: unknown): Payout[] {
  return payoutsInput.safeParse(stored).data ?? [];
}
