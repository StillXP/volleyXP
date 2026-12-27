import { poolSize } from "@volleyxp/core";
import { z } from "zod";
import { matchFormatInput } from "./matchFormat";

const POOLS = ["POOL_PLAY", "ROUND_ROBIN"];

const link = z.object({
  // Pools: the place in each pool. Brackets: 1 winner, 2 runner-up, 3 and below everyone else.
  place: z.number().int().min(1).max(64),
  andBelow: z.boolean().default(false),
  // The key of the stage they go to
  to: z.string().min(1).max(64),
});

const stage = z.object({
  // Names the stage within this format, for its links
  key: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(60),
  type: z.enum(["POOL_PLAY", "ROUND_ROBIN", "SINGLE_ELIM", "DOUBLE_ELIM"]),
  day: z.number().int().min(1).max(31).default(1),
  poolSize: z.number().int().min(poolSize.min).max(poolSize.max).nullable().default(null),
  matchFormat: matchFormatInput.nullable().default(null),
  next: z.array(link).max(64).default([]),
});

export type StageFormat = z.infer<typeof stage>;

/**
 * An event's stages in the order they are played, with where each one's teams go next.
 * Links only point forward, so a format can't loop, and teams always enter at the first
 * stage. A stage nothing leads to is allowed: a format can be saved before it's finished.
 */
export const stagesInput = z
  .array(stage)
  .max(32)
  .superRefine((stages, ctx) => {
    const at = new Map(stages.map((s, i) => [s.key, i]));
    const problem = (i: number, message: string) => ctx.addIssue({ code: "custom", path: [i], message });
    if (at.size !== stages.length) ctx.addIssue({ code: "custom", message: "Each stage needs its own key" });

    stages.forEach((s, i) => {
      const pools = POOLS.includes(s.type);
      if (pools && !s.poolSize) problem(i, "Pools need a size");
      if (!pools && s.poolSize) problem(i, "Only pools have a size");
      if (pools && (s.matchFormat?.losers || s.matchFormat?.rounds?.length)) problem(i, "Only a bracket's format can change by side or round");
      if (!pools && [s.matchFormat, s.matchFormat?.losers, ...(s.matchFormat?.rounds ?? [])].some((f) => f?.sets === 2)) {
        problem(i, "A bracket match can't be 2 sets, since it could end level");
      }
      if (s.type !== "DOUBLE_ELIM" && (s.matchFormat?.losers || s.matchFormat?.rounds?.some((r) => r.side === "losers"))) {
        problem(i, "Only double elimination has a losers bracket");
      }

      if (new Set(s.next.map((l) => l.place)).size !== s.next.length) problem(i, "Each place can go to only one stage");
      for (const l of s.next) {
        const to = at.get(l.to);
        if (to === undefined) problem(i, "A link points to a stage that isn't here");
        else if (to <= i) problem(i, "Teams can only go on to a later stage");
        else if (stages[to]!.day < s.day) problem(i, "A stage can't be played before the stages that feed it");
        if (pools && (l.andBelow || (s.poolSize && l.place > s.poolSize))) problem(i, "A pool has no such place");
        if (!pools && (l.place > 3 || l.andBelow !== (l.place === 3))) problem(i, "A bracket sends on its winner, its runner-up or everyone else");
      }
    });
  });

/** What a template keeps: the format and its size, but no teams, prizes or courts. */
export const formatTemplateInput = z
  .object({
    name: z.string().trim().min(1).max(60),
    teamSize: z.number().int().min(1).max(20),
    entryCap: z.number().int().min(2).max(512),
    days: z.number().int().min(1).max(31).default(1),
    stages: stagesInput.refine((list) => list.length > 0, "Add a stage first"),
  })
  .refine((t) => t.stages.every((s) => s.day <= t.days), "A stage is on a day the event doesn't have");

/** Stages read back from a JSON column, or null when they can't be read. */
export function readStages(stored: unknown): StageFormat[] | null {
  return stagesInput.safeParse(stored).data ?? null;
}
