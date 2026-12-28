import { ordinal } from "@volleyxp/core";
import type { AppRouter } from "../server/root";
import type { inferRouterOutputs } from "@trpc/server";
import type { BadgeProps } from "@squilp/react";
import { shortDay } from "./days";
import { formatSummary, teamSizeName } from "./eventSummary";
import type { Payout } from "./payouts";
import { isPools } from "./stageFlow";
import type { HomePlace, HomeState, NextMatch } from "./tournamentHome";

// The words on a tournament's page, for visitors.

export type HomeTournament = inferRouterOutputs<AppRouter>["tournament"]["getById"];
export type HomeEvent = HomeTournament["events"][number];

type Badge = { label: string; tone: NonNullable<BadgeProps["tone"]> };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const stateBadge: Record<HomeState, Badge> = {
  open: { label: "Registration open", tone: "info" },
  upcoming: { label: "Upcoming", tone: "neutral" },
  live: { label: "Live", tone: "live" },
  completed: { label: "Completed", tone: "success" },
  cancelled: { label: "Cancelled", tone: "danger" },
};

export const isFull = (e: Pick<HomeEvent, "entryCap" | "teams">) => e.entryCap !== null && e.teams >= e.entryCap;

/** Open spots until the tournament starts, then where the event stands. */
export function eventBadge(e: Pick<HomeEvent, "state" | "entryCap" | "teams">, tournament: HomeState): Badge {
  if (e.state === "live") return { label: "Live", tone: "live" };
  if (e.state === "completed") return { label: "Completed", tone: "success" };
  if (tournament === "cancelled") return { label: "Cancelled", tone: "danger" };
  if (tournament === "live" || tournament === "completed") return { label: "Upcoming", tone: "neutral" };
  if (e.state === "published") return { label: "Not open yet", tone: "neutral" };
  if (e.state === "closed") return { label: "Registration closed", tone: "neutral" };
  if (e.entryCap === null) return { label: "Open", tone: "success" };
  return isFull(e) ? { label: "Full", tone: "neutral" } : { label: `${plural(e.entryCap - e.teams, "spot")} left`, tone: "success" };
}

const setsName = (sets: number) => (sets === 1 ? "Single set" : sets === 2 ? "2 sets" : `Best of ${sets}`);

/** "Double elimination", or "Pools, then playoffs" */
function shapeName(stages: HomeEvent["stages"]) {
  const pools = stages.filter((s) => isPools(s.type)).length;
  return stages.length > 1 && pools > 0 && pools < stages.length ? "Pools, then playoffs" : formatSummary(stages);
}

/** "Doubles · Best of 3 · Pools, then playoffs" */
export const eventShape = (e: HomeEvent) =>
  [teamSizeName(e.teamSize), e.sets !== null && setsName(e.sets), e.stages.length > 0 && shapeName(e.stages)].filter(Boolean).join(" · ");

/** "Doubles · 16 teams · Double elimination" */
export const resultShape = (e: HomeEvent) => [teamSizeName(e.teamSize), plural(e.teams, "team"), e.stages.length > 0 && shapeName(e.stages)].filter(Boolean).join(" · ");

/** "5 of 16 teams · 3 on the waitlist", "Gold bracket · Losers final · 16 teams" or "Won by Net Gains · 8 teams" */
export function eventStanding(e: HomeEvent, tournament: HomeState) {
  const teams = plural(e.teams, "team");
  const winner = e.places.length > 0 && e.places[0]!.pool === null ? e.places[0] : undefined;
  if (e.state === "completed") return [winner && `Won by ${winner.name}`, teams].filter(Boolean).join(" · ");
  if (e.state === "live") return [e.now, teams].filter(Boolean).join(" · ");
  if (tournament === "live") return [e.starts && `Starts ${shortDay(e.starts)}`, teams].filter(Boolean).join(" · ");
  if (e.entryCap === null) return `${teams} · No team limit`;
  return [`${e.teams} of ${plural(e.entryCap, "team")}`, e.waiting > 0 && `${e.waiting} on the waitlist`].filter(Boolean).join(" · ");
}

const prize = (p: Payout) => (p.amount !== undefined ? `$${p.amount.toLocaleString("en-US")}` : p.item!);

/** "Prizes: $500 1st · $250 2nd · $100 3rd · 2 more" */
export function prizesText(payouts: Payout[]) {
  if (payouts.length === 0) return null;
  const more = payouts.length - 3;
  return `Prizes: ${[...payouts.slice(0, 3).map((p) => `${prize(p)} ${ordinal(p.place)}`), ...(more > 0 ? [`${more} more`] : [])].join(" · ")}`;
}

/** "Seed 1 · $500" */
export function placeDetail(place: HomePlace, payouts: Payout[]) {
  // Winning a pool isn't finishing first, so it has no prize of its own.
  const won = place.pool === null ? payouts.find((p) => p.place === place.place) : undefined;
  return [place.seed !== null && `Seed ${place.seed}`, won && prize(won)].filter(Boolean).join(" · ") || undefined;
}

/** "10:30 AM · Court 1 · Men’s Open · Losers round 2" */
export const nextText = (m: Omit<NextMatch, "time"> & { time: Date | string | null }) =>
  [m.time && new Date(m.time).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }), m.court, m.event, m.round].filter(Boolean).join(" · ");

export const directionsLink = (venue: { name: string; address: string }) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${venue.name}, ${venue.address}`)}`;
