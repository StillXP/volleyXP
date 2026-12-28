import { ordinal } from "@volleyxp/core";
import { planPools, poolCount } from "../server/poolPlan";
import type { StageFormat } from "./eventFormat";
import { isPools } from "./stageFlow";

/** One stage of a format, worked through as if every team up to the limit had signed up. */
export interface StagePlan {
  /** Who plays in it, in seed order: "Seed 1", or "1st, Pool A" from an earlier stage. */
  teams: string[];
  /** The same teams dealt into pools; none for a bracket. */
  pools: { name: string; teams: string[] }[];
  /** The stages that send teams here. */
  parents: string[];
  /** How many stages come before it, counting the longest way here. */
  depth: number;
  /** What keeps it from being played as it stands. */
  warning: string | null;
}

/** How many teams to plan for when an event has no limit. */
export const usualTeams = 16;

interface Entry {
  label: string;
  /** The pool it came from, so a new pool can keep old opponents apart. */
  group: string | null;
  place: number;
}

/** The words for a link: "1st, 2nd", "1st to 5th", "Winner" or "Everyone else". */
export function linkLabel(stage: Pick<StageFormat, "type" | "next">, to: string) {
  const links = stage.next.filter((l) => l.to === to).sort((a, b) => a.place - b.place);
  const words = links.map((l) => (isPools(stage.type) ? ordinal(l.place) : l.andBelow ? "Everyone else" : l.place === 1 ? "Winner" : l.place === 2 ? "Runner-up" : ordinal(l.place)));
  return words.length > 4 ? `${words[0]} to ${words.at(-1)}` : words.join(", ");
}

function problem(stage: StageFormat, teams: number, first: boolean): string | null {
  if (teams === 0) return first ? null : "No teams come here yet";
  if (teams < 2) return "Needs at least 2 teams";
  if (!isPools(stage.type)) return teams > 64 ? "A bracket holds 64 teams at most" : null;
  const count = poolCount(teams, stage.poolSize ?? 0);
  return "problem" in count ? count.problem : null;
}

/**
 * Follows teams through a format, seeding each stage as stageFlow does once results are
 * in: every first place, then every second and so on. Stages come in the order they are
 * played, and links only go forward, so one pass is enough.
 */
export function planFormat(stages: StageFormat[], entrants: number): Map<string, StagePlan> {
  const plans = new Map<string, StagePlan>();
  const arriving = new Map<string, Entry[]>(stages.map((s) => [s.key, []]));
  if (stages[0]) arriving.set(stages[0].key, Array.from({ length: entrants }, (_, i) => ({ label: `Seed ${i + 1}`, group: null, place: 0 })));

  stages.forEach((stage, index) => {
    const entries = arriving.get(stage.key)!.map((e, i) => ({ ...e, i })).sort((a, b) => a.place - b.place || a.i - b.i);
    const parents = stages.filter((s) => s.next.some((l) => l.to === stage.key)).map((s) => s.key);
    const warning = problem(stage, entries.length, index === 0);
    const send = (place: number, label: string, group: string | null) => {
      const link = stage.next.find((l) => l.place === place || (l.andBelow && place > l.place));
      if (link) arriving.get(link.to)?.push({ label, group, place: link.place });
    };

    let pools: StagePlan["pools"] = [];
    if (isPools(stage.type)) {
      const count = poolCount(entries.length, stage.poolSize ?? 0);
      if (!("problem" in count)) {
        const planned = planPools(entries.map((_, i) => String(i)), count.count, (i) => entries[Number(i)]!.group);
        pools = planned.map((p) => ({ name: p.name, teams: p.teamIds.map((i) => entries[Number(i)]!.label) }));
        const most = Math.max(...pools.map((p) => p.teams.length));
        for (let place = 1; place <= most; place++) {
          for (const p of pools) if (p.teams.length >= place) send(place, `${ordinal(place)}, ${p.name}`, `${stage.key} ${p.name}`);
        }
      }
    } else {
      entries.forEach((_, i) => send(i + 1, `${["Winner", "Runner-up"][i] ?? ordinal(i + 1)}, ${stage.name}`, null));
    }
    plans.set(stage.key, {
      teams: entries.map((e) => e.label),
      pools,
      parents,
      depth: 1 + Math.max(0, ...parents.map((p) => plans.get(p)?.depth ?? 0)),
      warning,
    });
  });
  return plans;
}

/** How many matches a stage has with this many teams. */
export function matchCount(stage: Pick<StageFormat, "type">, plan: Pick<StagePlan, "teams" | "pools">) {
  if (isPools(stage.type)) return plan.pools.reduce((sum, p) => sum + (p.teams.length * (p.teams.length - 1)) / 2, 0);
  const teams = plan.teams.length;
  if (teams < 2) return 0;
  return stage.type === "DOUBLE_ELIM" && teams > 2 ? 2 * teams - 2 : teams - 1;
}
