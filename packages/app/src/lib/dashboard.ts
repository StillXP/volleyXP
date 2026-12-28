import type { BadgeProps } from "@squilp/react";
import { ordinal } from "@volleyxp/core";
import { dayRange, shortDay } from "./days";
import type { EventRecord } from "./eventPlaces";
import { eventProgress, type EventSummary } from "./eventSummary";
import { REGISTRATION_POLL_MS } from "./pollInterval";
import type { EventState, HomeState } from "./tournamentHome";
import { SHOWS_NAMES } from "./tournamentTeams";
import { eventBadge, stateBadge } from "./tournamentText";

// Someone's own page: the tournaments they run, the teams they play on, and how they finished.

/** Teams that are through to the next stage and wait for the organizer to confirm them. */
export interface ToConfirm {
  /** The stage they go to, or the first of several. */
  stageId: string;
  /** The stages that finished. */
  from: string[];
  teams: number;
  /** They don't fit the stage as it is set up. */
  problem: boolean;
}

export interface RunEvent extends EventSummary {
  id: string;
  state: EventState | "draft";
  waiting: number;
  confirm: ToConfirm | null;
}

export interface RunTournament {
  id: string;
  name: string;
  state: HomeState | "draft";
  startDate: string | null;
  endDate: string | null;
  venue: string | null;
  events: RunEvent[];
}

export interface PastTournament {
  id: string;
  name: string;
  cancelled: boolean;
  startDate: string | null;
  endDate: string | null;
  events: number;
  teams: number;
}

export interface PlayingTeam {
  id: string;
  name: string;
  state: "live" | "registered" | "waiting" | "cancelled";
  /** Its place in line while it waits for a spot. */
  line: number | null;
  /** Everyone on it, and the names of the others. */
  players: number;
  teammates: string[];
  event: { id: string; name: string; teamSize: number };
  tournament: string;
  startDate: string | null;
  endDate: string | null;
  venue: string | null;
  /** Its match being played, or else its next one. */
  match: { round: string; opponent: string | null; live: boolean } | null;
  record: EventRecord;
}

export interface MyTournaments {
  running: RunTournament[];
  past: PastTournament[];
  teams: PlayingTeam[];
}

export interface MyResult {
  eventId: string;
  event: string;
  tournament: string;
  day: string | null;
  teammates: string[];
  /** Null when the results don't settle it. */
  place: number | null;
  /** How many teams played. */
  teams: number;
  record: EventRecord;
}

type Badge = { label: string; tone: NonNullable<BadgeProps["tone"]> };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const dots = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" · ");
const draft: Badge = { label: "Draft", tone: "neutral" };

/** Over for the organizer: completed, called off, or its last day went by without it ever starting. */
export const isPast = (state: HomeState | "draft", lastDayPassed: boolean) =>
  state === "completed" || state === "cancelled" || (lastDayPassed && (state === "open" || state === "upcoming"));

/** Live ones first, then the soonest, then those with no dates. */
export function byNextUp<T extends { state: string; startDate: string | null }>(a: T, b: T) {
  return Number(b.state === "live") - Number(a.state === "live") || (a.startDate ?? "9999").localeCompare(b.startDate ?? "9999");
}

export const runBadge = (state: RunTournament["state"]): Badge => (state === "draft" ? draft : stateBadge[state]);

/** "Jun 19 to 20, 2027 · Ocean Beach Courts" */
export const whenWhere = (t: Pick<RunTournament, "startDate" | "endDate" | "venue">) => dots(t.startDate ? dayRange(t.startDate, t.endDate) : "No dates yet", t.venue);

export function runEventBadge(e: RunEvent, tournament: RunTournament["state"]): Badge {
  if (e.confirm) return { label: "Needs you", tone: "warning" };
  if (e.state === "draft") return draft;
  return eventBadge({ ...e, state: e.state }, tournament === "draft" ? "upcoming" : tournament);
}

/** "Pools finished. Confirm the 8 teams moving on.", or how far the event has got. */
export function runEventText(e: RunEvent) {
  if (e.confirm) {
    const { from, teams, problem } = e.confirm;
    return `${from.join(" and ")} finished. ${problem ? "Check" : "Confirm"} the ${plural(teams, "team")} moving on.`;
  }
  return dots(eventProgress(e), e.waiting > 0 && `${e.waiting} on the waitlist`);
}

/** Straight to the teams to confirm, or to the event's format. */
export const runEventHref = (e: Pick<RunEvent, "id" | "confirm">) => `/event/${e.id}/manage/format${e.confirm ? `/${e.confirm.stageId}` : ""}`;

/** "May 31, 2027 · 2 events · 24 teams" */
export const pastText = (t: PastTournament) => dots(t.cancelled && "Cancelled", t.startDate && dayRange(t.startDate, t.endDate), plural(t.events, "event"), plural(t.teams, "team"));

export const teamBadge = ({ state }: Pick<PlayingTeam, "state">): Badge =>
  state === "live" ? stateBadge.live : state === "cancelled" ? stateBadge.cancelled : state === "waiting" ? { label: "On the waitlist", tone: "neutral" } : { label: "Registered", tone: "success" };

/** "with Theo Lopez", or "4 players" on a team too big to name them all. */
export function teamDetail({ players, teammates, state, event }: PlayingTeam) {
  if (state !== "live" && players < event.teamSize) return `${players} of ${event.teamSize} players`;
  return event.teamSize <= SHOWS_NAMES && teammates.length > 0 ? `with ${teammates.join(", ")}` : plural(players, "player");
}

/** "Next match: vs Kim/Alvarez · Winners semifinal", "2nd in line for a spot" or "Starts Sat, Jun 19" */
export function teamNews(t: PlayingTeam): string | null {
  if (t.state === "cancelled") return null;
  if (t.state === "waiting") return t.line === null ? null : `${ordinal(t.line)} in line for a spot`;
  if (t.state === "registered") return t.startDate ? `Starts ${shortDay(t.startDate)}` : null;
  if (t.match) return `${t.match.live ? "Playing now" : "Next match"}: ${dots(t.match.opponent && `vs ${t.match.opponent}`, t.match.round)}`;
  const { wins, losses, draws } = t.record;
  return wins + losses + draws > 0 ? `${recordText(t.record)} so far` : "Your matches aren’t set yet";
}

/** "May 16, 2027 · Men’s Open · with Theo Lopez" */
export const resultText = (r: MyResult) => dots(r.day && dayRange(r.day, null), r.event, r.teammates.length > 0 && `with ${r.teammates.join(", ")}`);

/** "1st of 32" */
export const placeText = ({ place, teams }: Pick<MyResult, "place" | "teams">) => (place === null ? plural(teams, "team") : `${ordinal(place)} of ${teams}`);

/** "6–1", with draws last when there are any, and how to say it. */
export const recordText = ({ wins, losses, draws }: EventRecord) => [wins, losses, ...(draws > 0 ? [draws] : [])].join("–");
export const recordSpoken = ({ wins, losses, draws }: EventRecord) =>
  [plural(wins, "win"), plural(losses, "loss", "losses"), draws > 0 && plural(draws, "draw")].filter(Boolean).join(", ");

/** How often the page checks again: only while something on it can change by itself. */
export function dashboardPollInterval(data: MyTournaments | undefined): number | false {
  const moving = data?.running.some((t) => t.state === "live" || t.state === "open") || data?.teams.some((t) => t.state !== "cancelled");
  return moving ? REGISTRATION_POLL_MS : false;
}
