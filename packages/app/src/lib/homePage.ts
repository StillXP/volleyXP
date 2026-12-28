import type { BadgeProps } from "@squilp/react";
import { byNextUp } from "./dashboard";
import { REGISTRATION_POLL_MS } from "./pollInterval";
import type { EventState, HomeState } from "./tournamentHome";
import { stateBadge } from "./tournamentText";

// The home page's tournaments, for anyone.

export interface ListedTournament {
  id: string;
  name: string;
  image: string | null;
  state: HomeState;
  /** It is over, or its last day went by without it ever starting. */
  past: boolean;
  startDate: string | null;
  endDate: string | null;
  venue: string | null;
  events: { name: string; state: EventState; entryCap: number | null; teams: number }[];
  /** Matches being played now. */
  playing: number;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What is on, what is next and what is over, each in the order to show it. */
export function homeSections(all: ListedTournament[], query = "") {
  const words = query.trim().toLowerCase();
  const found = all.filter((t) => [t.name, t.venue ?? ""].some((text) => text.toLowerCase().includes(words)));
  const current = found.filter((t) => !t.past).sort(byNextUp);
  return {
    live: current.filter((t) => t.state === "live"),
    next: current.filter((t) => t.state !== "live"),
    past: found.filter((t) => t.past).sort((a, b) => (b.startDate ?? "").localeCompare(a.startDate ?? "")),
  };
}

/** A past one needs no badge: its heading says it is over. */
export const listedBadge = (t: Pick<ListedTournament, "state" | "past">): { label: string; tone: NonNullable<BadgeProps["tone"]> } | null => (t.past ? null : stateBadge[t.state]);

/** The one fact on a card: "4 matches being played", "9 spots left", "Registration isn’t open yet" or "24 teams" */
export function listedFact(t: ListedTournament): string {
  const teams = plural(t.events.reduce((sum, e) => sum + e.teams, 0), "team");
  if (t.past) return teams;
  if (t.state === "live") return t.playing > 0 ? `${plural(t.playing, "match", "matches")} being played` : teams;
  const open = t.events.filter((e) => e.state === "open");
  if (open.length === 0) return t.events.some((e) => e.state === "closed") ? "Registration closed" : "Registration isn’t open yet";
  // Without a limit there is no number of spots to give.
  if (open.some((e) => e.entryCap === null)) return `${teams} signed up`;
  const spots = open.reduce((sum, e) => sum + Math.max(0, e.entryCap! - e.teams), 0);
  return spots > 0 ? `${plural(spots, "spot")} left` : "Every open event is full";
}

/** How often the page checks again: only while something on it can change by itself. */
export const homeListPollInterval = (list: ListedTournament[] | undefined): number | false => (list?.some((t) => !t.past) ? REGISTRATION_POLL_MS : false);
