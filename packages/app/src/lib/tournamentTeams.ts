import type { AppRouter } from "../server/root";
import type { inferRouterOutputs } from "@trpc/server";
import { registrationPollInterval } from "./pollInterval";

// Every team in a tournament, under the event it plays in.

export type TeamsPage = inferRouterOutputs<AppRouter>["tournament"]["getTeams"];
export type TeamsEvent = TeamsPage["events"][number];
type ListedTeam = TeamsEvent["teams"][number];

/** The largest team whose players are named. A bigger team's names don't fit on its line, so they are counted. */
export const SHOWS_NAMES = 2;

/** "Marcus Reyes, Theo Lopez", "4 players", or "3 of 4 players" while teams are still filling up. */
export function playersText(team: Pick<ListedTeam, "waiting" | "players" | "names">, e: Pick<TeamsEvent, "status" | "teamSize">) {
  if (team.waiting) return "On the waitlist";
  // Teams an organizer added by hand have no players recorded.
  if (team.players === 0) return undefined;
  const started = e.status === "IN_PROGRESS" || e.status === "COMPLETED";
  if (!started && team.players < e.teamSize) return [...team.names, `${team.players} of ${e.teamSize} players`].join(" · ");
  return team.names.length > 0 ? team.names.join(", ") : team.players === 1 ? "1 player" : `${team.players} players`;
}

/** The events with teams, narrowed to one event and to teams with the text in their name or a named player's. */
export function filterTeams<T extends TeamsEvent>(events: T[], { query, event }: { query: string; event?: string }): T[] {
  const text = query.trim().toLowerCase();
  return events
    .filter((e) => !event || e.id === event)
    .map((e) => ({ ...e, teams: e.teams.filter((t) => [t.name, ...t.names].some((name) => name.toLowerCase().includes(text))) }))
    .filter((e) => e.teams.length > 0);
}

/** How often the page checks again: as often as the event with the most reason to, and never once nobody can join. */
export function teamsPollInterval(page: { status: string; events: { status: string }[] } | undefined): number | false {
  if (!page || page.status === "COMPLETED" || page.status === "CANCELLED") return false;
  const every = page.events.map((e) => registrationPollInterval(e.status)).filter((ms) => ms !== false);
  return every.length > 0 ? Math.min(...every) : false;
}
