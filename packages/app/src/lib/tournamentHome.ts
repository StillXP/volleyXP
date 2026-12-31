import type { MatchCardProps } from "@volleyxp/core";
import { matchCards, matchName, startText, type StageData, type StageMatch } from "./stageView";
import { poolFinished, poolStandings } from "./poolStandings";
import { bracketPlacings, isPools, type FlowStage } from "./stageFlow";
import { eventFinished, type EventSummary } from "./eventSummary";
import { LIVE_POLL_MS, REGISTRATION_POLL_MS } from "./pollInterval";

// What a tournament's page works out from its events and their matches (Squilp's 0155).

export type EventState = "published" | "open" | "closed" | "live" | "completed";
export type HomeState = "open" | "upcoming" | "live" | "completed" | "cancelled";

/** An event as the navigation lists it, with a page for each stage that has matches. */
export interface EventPlace {
  id: string;
  name: string;
  pages: { id: string; name: string }[];
}

/** A stage with its matches, and the event it belongs to. */
export interface HomeStage {
  id: string;
  name: string;
  type: FlowStage["type"];
  /** What tells its rounds from another stage's in the same event, such as "Silver". See stageTag. */
  tag: string | null;
  /** The day it is played, or null while the tournament has no dates. */
  day: string | null;
  event: { id: string; name: string };
  data: StageData;
}

export interface LiveMatch {
  id: string;
  eventId: string;
  /** "Coed Quads · Losers final" */
  title: string;
  card: MatchCardProps;
  /** The better event seed of its two teams, or null when neither has one. */
  seed: number | null;
}

export interface NextMatch {
  id: string;
  eventId: string;
  teams: string;
  event: string;
  round: string;
  court: string | null;
  /** "10:30 AM", on the venue's clock. */
  time: string | null;
}

export interface HomePlace {
  /** Teams that go out together share one. */
  place: number;
  /** Set for the winners of a last stage that is several pools: "Pool A". */
  pool: string | null;
  name: string;
  seed: number | null;
}

/** Where a published event stands. */
export function eventState(status: keyof typeof eventStates, stages: EventSummary["stages"]): EventState {
  return eventFinished({ status, stages }) ? "completed" : eventStates[status];
}
const eventStates = { DRAFT: "published", PUBLISHED: "published", REGISTRATION: "open", SEEDING: "closed", IN_PROGRESS: "live", COMPLETED: "completed" } as const;

/**
 * Where the whole tournament stands. It is live from its first match until every event is
 * over, so an evening between two events' days is still live. An event that never opened
 * holds it back only until the tournament's last day has passed.
 */
export function homeState(status: string, events: EventState[], lastDayPassed: boolean): HomeState {
  if (status === "CANCELLED") return "cancelled";
  if (status === "COMPLETED") return "completed";
  const counted = lastDayPassed ? events.filter((e) => e !== "published") : events;
  if (counted.length > 0 && counted.every((e) => e === "completed")) return "completed";
  if (events.some((e) => e === "live" || e === "completed")) return "live";
  return events.includes("open") ? "open" : "upcoming";
}

/** "Silver" for a Silver bracket, when its event has other brackets with the same rounds. The same goes for pools. */
export function stageTag(stage: { name: string; type: FlowStage["type"] }, all: { type: FlowStage["type"] }[]): string | null {
  if (all.filter((s) => isPools(s.type) === isPools(stage.type)).length < 2) return null;
  return stage.name.replace(/\s+bracket$/i, "");
}

/** "Losers final", or "Silver · Semifinal" in an event with several brackets. */
export const roundOf = ({ tag, type, data }: HomeStage, match: StageMatch) => [tag, matchName(type, match, data)].filter(Boolean).join(" · ");

const best = (...seeds: (number | null | undefined)[]) => {
  const known = seeds.filter((s): s is number => typeof s === "number");
  return known.length > 0 ? Math.min(...known) : null;
};

/** Every match being played, in the order of the events and stages. An event's own page leaves its name out of the titles. */
export const liveMatches = (stages: HomeStage[], named = true): LiveMatch[] =>
  stages.flatMap((stage) => {
    const { type, event, data } = stage;
    const playing = data.matches.filter((m) => m.status === "IN_PROGRESS");
    if (playing.length === 0) return [];
    const cards = matchCards(type, data);
    return playing.flatMap((m) => {
      const card = cards.get(m.id);
      return card ? [{ id: m.id, eventId: event.id, title: [named && event.name, roundOf(stage, m)].filter(Boolean).join(" · "), card, seed: best(m.team1?.seed, m.team2?.seed) }] : [];
    });
  });

/**
 * The two live matches a phone shows: one from each event, the match with its highest
 * seed. With one event they are its two highest, and with more the two highest of all.
 */
export function phoneMatches(matches: LiveMatch[]): LiveMatch[] {
  const ranked = matches.map((match, i) => ({ match, i })).sort((a, b) => (a.match.seed ?? Infinity) - (b.match.seed ?? Infinity) || a.i - b.i).map(({ match }) => match);
  const events = new Set(matches.map((m) => m.eventId));
  const pick = events.size === 1 ? ranked : ranked.filter((m, i) => ranked.findIndex((other) => other.eventId === m.eventId) === i);
  return pick.slice(0, 2);
}

/** "Winner of W1", as "Winner of Winners Round 1 - W1" is long for a list. */
export const shortSide = ({ name, placeholder }: MatchCardProps["team1"]) => (placeholder ? name.replace(/^(Winner|Loser) of .* - /, "$1 of ") : name);

/** Every match still to start: by day and time once they have them, then those whose teams are known. */
export function waitingMatches(stages: HomeStage[]) {
  const known = (m: StageMatch) => Number(m.team1 !== null) + Number(m.team2 !== null);
  return stages
    .flatMap((stage) => stage.data.matches.filter((m) => m.status === "SCHEDULED").map((match, at) => ({ stage, match, at })))
    .map((row) => ({ ...row, day: row.stage.day ?? "", time: row.match.scheduledTime ? new Date(row.match.scheduledTime) : null }))
    .sort((a, b) => a.day.localeCompare(b.day) || (a.time?.getTime() ?? Infinity) - (b.time?.getTime() ?? Infinity) || known(b.match) - known(a.match) || a.at - b.at);
}

/** The next matches to start. */
export function nextMatches(stages: HomeStage[], limit = 3): NextMatch[] {
  return waitingMatches(stages)
    .slice(0, limit)
    .flatMap(({ stage, match }) => {
      const { type, event, data } = stage;
      const card = matchCards(type, data).get(match.id);
      return card ? [{ id: match.id, eventId: event.id, teams: `${shortSide(card.team1)} vs ${shortSide(card.team2)}`, event: event.name, round: roundOf(stage, match), court: match.court?.name ?? null, time: startText(match) }] : [];
    });
}

/** "Gold bracket · Losers final", or just "Pools", for the stage an event is playing. */
export function nowPlaying(stages: HomeStage[]): string | null {
  const over = (m: StageMatch) => m.status === "COMPLETED" || m.status === "CANCELLED";
  const stage = stages.find((s) => s.data.matches.some((m) => m.status === "IN_PROGRESS")) ?? stages.find((s) => s.data.matches.some((m) => !over(m)));
  if (!stage) return null;
  if (isPools(stage.type)) return stage.name;
  const match = stage.data.matches.find((m) => m.status === "IN_PROGRESS") ?? stage.data.matches.find((m) => !over(m))!;
  return `${stage.name} · ${matchName(stage.type, match, stage.data)}`;
}

/**
 * The top three of an event's last stage. In single elimination both teams that lost a
 * semifinal are third. Several pools have no overall order, so each one's winner is given.
 */
export function topPlaces({ type, data: { pools, matches } }: Pick<HomeStage, "type" | "data">): HomePlace[] {
  const teams = new Map(matches.flatMap((m) => [m.team1, m.team2]).flatMap((t) => (t ? [[t.id, t] as const] : [])));
  const row = (teamId: string, place: number, pool: string | null = null): HomePlace => ({ place, pool, name: teams.get(teamId)?.name ?? "Unknown team", seed: teams.get(teamId)?.seed ?? null });
  if (isPools(type)) {
    const ranked = pools.map((p) => ({ name: p.name, matches: matches.filter((m) => m.poolId === p.id), teams: p.teams }));
    if (!ranked.every((p) => poolFinished(p.matches))) return [];
    if (ranked.length === 1) return poolStandings(ranked[0]!.teams, ranked[0]!.matches).slice(0, 3).map((t) => row(t.teamId, t.rank));
    return ranked.map((p) => row(poolStandings(p.teams, p.matches)[0]!.teamId, 1, p.name));
  }
  return (bracketPlacings(matches) ?? []).slice(0, type === "SINGLE_ELIM" ? 4 : 3).map((id, i) => row(id, Math.min(i + 1, 3)));
}

/** How often the page checks again: scores in seconds, sign-ups and the next match less often. */
export function homePollInterval(page: { state: HomeState; live: unknown[] } | undefined): number | false {
  if (!page || page.state === "completed" || page.state === "cancelled") return false;
  return page.live.length > 0 ? LIVE_POLL_MS : REGISTRATION_POLL_MS;
}
