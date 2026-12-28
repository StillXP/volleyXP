import { ordinal } from "@volleyxp/core";
import type { BadgeProps } from "@squilp/react";
import type { AppRouter } from "../server/root";
import type { inferRouterOutputs } from "@trpc/server";
import { bracketRounds } from "./bracketDrawing";
import { toBracketView } from "./bracketView";
import { listOf } from "./courts";
import { shortDay } from "./days";
import { linkLabel, planFormat, usualTeams, type StagePlan } from "./formatPlan";
import { poolsText, roundName, setsText, stageSetsText, stageTypeNames } from "./formatText";
import { LIVE_POLL_MS, registrationPollInterval, WAITING_POLL_MS } from "./pollInterval";
import { bracketPlacings, isPools } from "./stageFlow";
import { topPlaces } from "./tournamentHome";

// The words on an event's pages, for visitors.

export type EventPage = inferRouterOutputs<AppRouter>["event"]["getPage"];
export type EventPageStage = EventPage["stages"][number];
type Badge = { label: string; tone: NonNullable<BadgeProps["tone"]> };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function pageBadge(e: Pick<EventPage, "status" | "state" | "tournament">): Badge {
  if (e.status === "DRAFT") return { label: "Draft", tone: "neutral" };
  if (e.tournament.status === "CANCELLED") return { label: "Cancelled", tone: "danger" };
  return (
    {
      published: { label: "Not open yet", tone: "neutral" },
      open: { label: "Registration open", tone: "info" },
      closed: { label: "Registration closed", tone: "neutral" },
      live: { label: "Live", tone: "live" },
      completed: { label: "Completed", tone: "success" },
    } as const
  )[e.state];
}

const over = (m: { status: string }) => m.status === "COMPLETED" || m.status === "CANCELLED";

/** Where a stage stands, or null until it has matches. */
export function stageState({ data: { matches } }: Pick<EventPageStage, "data">): "upcoming" | "live" | "completed" | null {
  if (matches.length === 0) return null;
  if (matches.every(over)) return "completed";
  return matches.some((m) => m.status !== "SCHEDULED") ? "live" : "upcoming";
}

export const stageBadges: Record<"upcoming" | "live" | "completed", Badge> = {
  upcoming: { label: "Upcoming", tone: "neutral" },
  live: { label: "Live", tone: "live" },
  completed: { label: "Completed", tone: "success" },
};

/** How each stage would be filled by as many teams as the event takes. */
export const planOf = (e: Pick<EventPage, "stages" | "entryCap">) => planFormat(e.stages.map((s) => s.format), e.entryCap ?? usualTeams);

/** "4 pools of 4 · 2 sets to 21" or "Double elimination · Best of 3 to 21 · Losers bracket: 1 set to 28" */
export function stageShape({ type, format, data }: EventPageStage, e: Pick<EventPage, "entryCap" | "rules">, plan: StagePlan) {
  const sets = stageSetsText(format.matchFormat, e.rules);
  if (isPools(type)) {
    // How many pools there are is a guess until teams fill them, unless the event has a limit to fill.
    const pools = data.pools.length > 0 ? data.pools : e.entryCap !== null ? plan.pools : [];
    return [pools.length > 0 ? poolsText(pools) : format.poolSize ? `Pools of up to ${format.poolSize}` : stageTypeNames[type], sets].join(" · ");
  }
  const double = type === "DOUBLE_ELIM";
  const rounds = bracketRounds(data.matches.length > 0 ? toBracketView(data.matches).teams.length : plan.teams.length, double);
  const { losers, rounds: changes = [] } = format.matchFormat ?? {};
  return [
    stageTypeNames[type],
    sets,
    losers && `Losers bracket: ${setsText(losers)}`,
    ...changes.map((c) => `${roundName(double, c, rounds)}${c.roundsFromEnd === 0 ? "" : " on"}: ${setsText(c)}`),
  ].filter(Boolean).join(" · ");
}

/** "Gold" for a Gold bracket. */
const short = (name: string) => name.replace(/\s+bracket$/i, "");

/** "1st and 2nd", "Winner and runner-up" */
const placesText = (label: string) => listOf(label.split(", ").map((word, i) => (i > 0 && /^[A-Z]/.test(word) ? word[0]!.toLowerCase() + word.slice(1) : word)));

/** "1st and 2nd go to Gold, 3rd and 4th to Silver", or "went" once it is over. */
export function goesToText(stage: EventPageStage, all: EventPageStage[]) {
  const targets = [...new Set(stage.format.next.map((l) => l.to))].flatMap((to) => {
    const target = all.find((s) => s.id === to);
    return target ? [{ places: placesText(linkLabel(stage.format, to)), name: short(target.name) }] : [];
  });
  if (targets.length === 0) return null;
  const several = / (and|to) /.test(targets[0]!.places);
  const verb = stageState(stage) === "completed" ? "went" : several ? "go" : "goes";
  return targets.map(({ places, name }, i) => (i === 0 ? `${places} ${verb} to ${name}` : `${places} to ${name}`)).join(", ");
}

/** "1st and 2nd in each pool" before a stage has its teams, "8 teams from Pools" after. Null for the first stage. */
export function comesFromText(stage: EventPageStage, all: EventPageStage[], plans: Map<string, StagePlan>) {
  const parents = all.filter((s) => s.format.next.some((l) => l.to === stage.id));
  if (parents.length === 0) return null;
  if (stage.data.matches.length > 0) {
    const teams = new Set(stage.data.matches.flatMap((m) => [m.team1Id, m.team2Id]).filter(Boolean));
    return `${plural(teams.size, "team")} from ${listOf(parents.map((p) => p.name))}`;
  }
  return listOf(
    parents.map((p) => {
      const places = placesText(linkLabel(p.format, stage.id));
      if (!isPools(p.type)) return `${places} from ${p.name}`;
      return parents.length === 1 && plans.get(p.id)?.pools.length !== 1 ? `${places} in each pool` : `${places} in ${p.name}`;
    })
  );
}

/** A stage's card under its name and shape: how far it has got, then who goes where, then its day while it is to come. */
export function stageLines(stage: EventPageStage, e: Pick<EventPage, "stages">, plans: Map<string, StagePlan>): string[] {
  const { matches } = stage.data;
  const state = stageState(stage);
  const winner = isPools(stage.type) ? undefined : bracketPlacings(matches)?.[0];
  const won = winner && matches.flatMap((m) => [m.team1, m.team2]).find((t) => t?.id === winner)?.name;
  const to = goesToText(stage, e.stages);
  return [
    state && `${matches.filter(over).length} of ${plural(matches.length, "match", "matches")} played`,
    won ? `Won by ${won}` : isPools(stage.type) && to ? null : comesFromText(stage, e.stages, plans),
    to,
    state !== "live" && state !== "completed" && stage.day && shortDay(stage.day),
  ].filter((line): line is string => !!line);
}

/** How each stage that decides places ended, the main one first with its top three and the others with their top two. */
export const resultsOf = (e: Pick<EventPage, "stages">) =>
  e.stages
    .filter((s) => s.format.next.length === 0)
    .map((stage, i) => ({ stage, main: i === 0, places: topPlaces(stage).filter((p) => i === 0 || p.place <= 2) }))
    .filter((r) => r.places.length > 0);

/** "Seed 3" once an event has started, "3 of 4 players" while teams are still filling up. */
export function teamDetail(team: EventPage["teams"][number], e: Pick<EventPage, "state" | "teamSize">) {
  if (team.waiting) return "On the waitlist";
  if (e.state === "live" || e.state === "completed") return team.seed === null ? undefined : `Seed ${team.seed}`;
  // Teams an organizer added by hand have no players recorded.
  if (team.players === 0) return undefined;
  return team.players < e.teamSize ? `${team.players} of ${plural(e.teamSize, "player")}` : plural(team.players, "player");
}

export const prizeRows = (e: Pick<EventPage, "payouts">) =>
  e.payouts.map((p) => ({ place: p.label ?? ordinal(p.place), prize: p.amount !== undefined ? `$${p.amount.toLocaleString("en-US")}` : p.item! }));

/** How often its pages check again: scores in seconds, sign-ups less often, and never once it is over. */
export function eventPollInterval(e: Pick<EventPage, "status" | "state" | "stages"> | undefined): number | false {
  if (!e || e.state === "completed") return false;
  if (e.stages.some((s) => s.data.matches.some((m) => m.status === "IN_PROGRESS"))) return LIVE_POLL_MS;
  return e.state === "live" ? WAITING_POLL_MS : registrationPollInterval(e.status);
}
