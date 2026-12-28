import { addDays, shortDay } from "./days";

type StageType = "POOL_PLAY" | "ROUND_ROBIN" | "SINGLE_ELIM" | "DOUBLE_ELIM";

/** An event as the organizer's list shows it. */
export interface EventSummary {
  name: string;
  teamSize: number;
  entryCap: number | null;
  status: "DRAFT" | "PUBLISHED" | "REGISTRATION" | "SEEDING" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  firstDay: number;
  stages: { type: StageType; matches: number; done: number }[];
  teams: number;
  winner: string | null;
  /** The match being played, such as "Losers final". */
  now: string | null;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const sizes: Record<number, string> = { 1: "Singles", 2: "Doubles", 3: "Triples", 4: "Quads", 6: "Sixes" };
/** "Quads": how players say it, and how the app does everywhere. A size with no name reads "5 per team". */
export const teamSizeName = (size: number) => sizes[size] ?? `${size} per team`;

const types: Record<StageType, string> = {
  POOL_PLAY: "Round robin",
  ROUND_ROBIN: "Round robin",
  SINGLE_ELIM: "Single elimination",
  DOUBLE_ELIM: "Double elimination",
};

/** "Double elimination", or "3 pool stages, then 2 brackets" */
export function formatSummary(stages: { type: StageType }[]) {
  if (stages.length === 0) return "No format yet";
  if (stages.length === 1) return types[stages[0]!.type];
  const pools = stages.filter((s) => types[s.type] === "Round robin").length;
  const brackets = stages.length - pools;
  return [pools && plural(pools, "pool stage"), brackets && plural(brackets, "bracket")].filter(Boolean).join(", then ");
}

/** "Quads · 16 teams · 3 pool stages, then 2 brackets · 2 days" */
export const templateSummary = (t: { teamSize: number; entryCap: number; days: number; stages: { type: StageType }[] }) =>
  [teamSizeName(t.teamSize), `${t.entryCap} teams`, formatSummary(t.stages), t.days > 1 && `${t.days} days`].filter(Boolean).join(" · ");

/** Every stage has its matches, and all of them are over. */
export const eventFinished = (e: Pick<EventSummary, "status" | "stages">) =>
  e.status === "COMPLETED" || (e.status === "IN_PROGRESS" && e.stages.length > 0 && e.stages.every((s) => s.matches > 0 && s.done === s.matches));

export type StatusBadge = { label: string; tone: "neutral" | "success" | "live" | "danger"; solid?: boolean };

export function eventBadge(e: Pick<EventSummary, "status" | "stages">): StatusBadge {
  if (eventFinished(e)) return { label: "Finished", tone: "success" };
  if (e.status === "IN_PROGRESS") return { label: "Live", tone: "live", solid: true };
  if (e.status === "PUBLISHED") return { label: "Published", tone: "neutral" };
  if (e.status === "REGISTRATION") return { label: "Registration open", tone: "success" };
  if (e.status === "SEEDING") return { label: "Registration closed", tone: "neutral" };
  if (e.status === "CANCELLED") return { label: "Cancelled", tone: "danger" };
  return { label: "Draft", tone: "neutral" };
}

export function tournamentBadge(status: string): StatusBadge {
  if (status === "PUBLISHED") return { label: "Published", tone: "neutral" };
  if (status === "REGISTRATION") return { label: "Registration open", tone: "success" };
  if (status === "IN_PROGRESS") return { label: "Live", tone: "live", solid: true };
  if (status === "COMPLETED") return { label: "Finished", tone: "success" };
  if (status === "CANCELLED") return { label: "Cancelled", tone: "danger" };
  return { label: "Draft", tone: "neutral" };
}

/** "Quads · 3 pool stages, then 2 brackets · Sat, Jun 19" */
export const eventShape = (e: EventSummary, tournamentStart: string | null) =>
  [teamSizeName(e.teamSize), formatSummary(e.stages), tournamentStart && shortDay(addDays(tournamentStart, e.firstDay - 1))].filter(Boolean).join(" · ");

/** How far it has got: "11 of 16 teams signed up", "24 teams · 79 of 81 matches played · Losers final now" */
export function eventProgress(e: EventSummary) {
  if (eventFinished(e)) return [plural(e.teams, "team"), e.winner && `Won by ${e.winner}`].filter(Boolean).join(" · ");
  if (e.status === "IN_PROGRESS") {
    const all = e.stages.reduce((sum, s) => sum + s.matches, 0);
    const done = e.stages.reduce((sum, s) => sum + s.done, 0);
    return `${plural(e.teams, "team")} · ${done} of ${plural(all, "match", "matches")} played${e.now ? ` · ${e.now} now` : ""}`;
  }
  if ((e.status === "DRAFT" || e.status === "PUBLISHED") && e.teams === 0) return e.entryCap ? `${plural(e.entryCap, "team")} at most` : "No team limit yet";
  return e.entryCap ? `${e.teams} of ${plural(e.entryCap, "team")} signed up` : `${plural(e.teams, "team")} signed up`;
}
