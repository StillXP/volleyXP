import type { MatchCardProps } from "@volleyxp/core";
import type { AppRouter } from "../server/root";
import type { inferRouterOutputs } from "@trpc/server";
import { shortDay } from "./days";
import { LIVE_POLL_MS, WAITING_POLL_MS } from "./pollInterval";
import { matchCards, matchName, type StageMatch } from "./stageView";
import { shortSide, waitingMatches, type HomeStage } from "./tournamentHome";

// Every match in a tournament, in the order people look for them (Squilp's 0156).

export type MatchesPage = inferRouterOutputs<AppRouter>["tournament"]["getMatches"];

export interface ListedMatch {
  id: string;
  eventId: string;
  /** "Coed Quads · Losers final" */
  title: string;
  card: MatchCardProps;
  /** The day its stage is played, or null while the tournament has no dates. */
  day: string | null;
  /** When it is set to start. Dates arrive as strings over tRPC. */
  time: Date | string | null;
}

/** Being played, then to come in the order they start, then finished with the latest first. Called-off matches are left out. */
export function listMatches(stages: HomeStage[]): ListedMatch[] {
  const cards = new Map(stages.map((s) => [s.id, matchCards(s.type, s.data)]));
  const row = (stage: HomeStage, match: StageMatch): ListedMatch[] => {
    const card = cards.get(stage.id)!.get(match.id);
    if (!card) return [];
    // The heading over a group of matches has their time.
    const { startTime: _time, team1, team2, ...rest } = card;
    const short = (side: MatchCardProps["team1"]) => ({ ...side, name: shortSide(side) });
    return [{ id: match.id, eventId: stage.event.id, title: `${stage.event.name} · ${matchName(stage.type, match, stage.data)}`, card: { ...rest, team1: short(team1), team2: short(team2) }, day: stage.day, time: match.scheduledTime }];
  };
  const at = (time: Date | string | null | undefined) => (time ? new Date(time).getTime() : 0);
  const over = stages
    .flatMap((stage) => stage.data.matches.filter((m) => m.status === "COMPLETED").map((match, order) => ({ stage, match, order })))
    .sort((a, b) =>
      (b.stage.day ?? "").localeCompare(a.stage.day ?? "") || at(b.match.scheduledTime) - at(a.match.scheduledTime) || at(b.match.actualStartTime) - at(a.match.actualStartTime) || b.order - a.order
    );
  return [
    ...stages.flatMap((stage) => stage.data.matches.filter((m) => m.status === "IN_PROGRESS").flatMap((match) => row(stage, match))),
    ...waitingMatches(stages).flatMap(({ stage, match }) => row(stage, match)),
    ...over.flatMap(({ stage, match }) => row(stage, match)),
  ];
}

/** The days that have matches, first to last. */
export const matchDays = (matches: Pick<ListedMatch, "day">[]) => [...new Set(matches.flatMap((m) => m.day ?? []))].sort();

/** Today, as people at the tournament would say it: by the clock of the device they are looking at. */
export const today = (now = new Date()) =>
  [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");

/** The matches of one event, one day, and teams whose name has the text in it. */
export function filterMatches<T extends ListedMatch>(matches: T[], { query, event, day }: { query: string; event?: string; day?: string }): T[] {
  const text = query.trim().toLowerCase();
  return matches.filter(
    (m) =>
      (!event || m.eventId === event) &&
      (!day || m.day === day) &&
      (!text || [m.card.team1, m.card.team2].some((side) => !side.placeholder && side.name.toLowerCase().includes(text)))
  );
}

/** Neighbors that start together, under "10:30 AM", with the day too when `days` are mixed. When none has a time it is one group a day. */
export function byStart<T extends ListedMatch>(matches: T[], days: boolean): { label: string; matches: T[] }[] {
  const groups: { label: string; matches: T[] }[] = [];
  const timed = matches.some((m) => m.time);
  for (const m of matches) {
    const time = m.time ? new Date(m.time).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : timed && "Time not set";
    const label = [days && m.day && shortDay(m.day), time].filter(Boolean).join(" · ");
    if (groups.at(-1)?.label === label) groups.at(-1)!.matches.push(m);
    else groups.push({ label, matches: [m] });
  }
  return groups;
}

/** How often the page checks again: scores in seconds, and new matches less often until every event is over. */
export function matchesPollInterval(page: Pick<MatchesPage, "over"> & { matches: { card: { status: string } }[] } | undefined): number | false {
  if (!page || page.over) return false;
  return page.matches.some((m) => m.card.status === "live") ? LIVE_POLL_MS : WAITING_POLL_MS;
}
