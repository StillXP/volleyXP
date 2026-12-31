// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { HomeEvent, HomeTournament } from "../lib/tournamentText";

const h = vi.hoisted(() => ({ userId: null as string | null, wide: true, monitor: false, tournament: undefined as unknown, push: vi.fn() }));

vi.mock("next/navigation", () => ({ useParams: () => ({ id: "t1" }), useRouter: () => ({ push: h.push }) }));
vi.mock("../lib/auth-client", () => ({ authClient: { useSession: () => ({ data: h.userId ? { user: { id: h.userId } } : null, isPending: false }) } }));
vi.mock("../lib/trpc", () => ({ trpc: { tournament: { getById: { useQuery: () => ({ data: h.tournament, isLoading: false }) } } } }));
vi.mock("../lib/useWide", () => ({ useWide: (from?: string) => (from === "96rem" ? h.monitor : h.wide) }));

import TournamentPage from "../app/tournament/[id]/page";
import { expectAccessible } from "./a11y";

const event = (n: number, more: Partial<HomeEvent> = {}): HomeEvent => ({
  id: `e${n}`, name: `Event ${n}`, teamSize: 2, entryCap: 16, payouts: [], state: "open", stages: [{ type: "DOUBLE_ELIM" }], sets: 3, teams: 5, waiting: 0, starts: "2027-06-20", now: null, places: [], pages: [], ...more,
});
const show = (more: Partial<HomeTournament> = {}) => {
  h.tournament = {
    id: "t1", name: "Summer Open", image: null, description: "Two days.\n\n# Parking\n\nLot B", status: "REGISTRATION", state: "open", startDate: "2027-06-19", endDate: "2027-06-20",
    owner: { id: "owner", name: "Alex Kim" }, location: { id: "l1", name: "Riverside Park", address: "1 River Rd", notes: "Free parking.", timeZone: null },
    streams: [{ name: "Court 1 on YouTube", url: "https://youtube.com/live/a" }], live: [], next: [], events: [event(1), event(2)], ...more,
  } satisfies HomeTournament;
  return render(<TournamentPage />);
};
const card = (name: string) => within(screen.getByRole("article", { name }));
const titles = () => screen.getAllByRole("heading", { level: 2 }).filter((x) => !x.closest("dialog")).map((x) => x.textContent);
const live = (n: number, eventId: string, seed: number) => ({
  id: `m${n}`, eventId, seed, title: `Event · Match ${n}`,
  card: { shortId: `W${n}`, status: "live" as const, team1: { name: `A${n}`, placeholder: false, winner: false, setScores: [21, 12], totalSets: 1 }, team2: { name: `B${n}`, placeholder: false, winner: false, setScores: [18, 9], totalSets: 0 } },
});

beforeEach(() => { h.userId = null; h.wide = true; h.monitor = false; h.push.mockClear(); });
afterEach(cleanup);

describe("before a tournament", () => {
  it("leads with its events: open spots, prizes and a way to register", async () => {
    const { container } = show({ events: [
      event(1, { payouts: [{ place: 1, amount: 1500 }, { place: 2, item: "Medals" }] }),
      event(2, { teams: 16, waiting: 3 }),
      event(3, { entryCap: null, sets: 1, stages: [{ type: "ROUND_ROBIN" }] }),
      event(4, { state: "published", stages: [], sets: null, teams: 0 }),
    ] });
    expect(titles()).toEqual(["Events", "About", "Venue"]);
    expect(card("Event 1").getByText("11 spots left")).toBeTruthy();
    expect(card("Event 1").getByText("Doubles · Best of 3 · Double elimination")).toBeTruthy();
    expect(card("Event 1").getByText("Prizes: $1,500 1st · Medals 2nd")).toBeTruthy();
    expect(card("Event 2").getByText("16 of 16 teams · 3 on the waitlist")).toBeTruthy();
    expect(card("Event 2").getByRole("button", { name: "Join the waitlist" })).toBeTruthy();
    expect(card("Event 3").getByText("5 teams · No team limit")).toBeTruthy();
    expect(card("Event 4").getByText("Not open yet")).toBeTruthy();
    expect(card("Event 4").queryByRole("button", { name: "Register" })).toBeNull();
    await userEvent.click(card("Event 1").getByRole("button", { name: "Register" }));
    expect(h.push).toHaveBeenCalledWith("/event/e1");
    await expectAccessible(container);
  });

  it("says when and where it is, and who runs it", () => {
    show();
    expect(screen.getByText("Jun 19 to 20, 2027")).toBeTruthy();
    expect(screen.getByText("Riverside Park · 1 River Rd")).toBeTruthy();
    expect(screen.getByText("Hosted by Alex Kim")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Get directions/ }).getAttribute("href")).toContain("Riverside%20Park%2C%201%20River%20Rd");
    expect(screen.getByRole("heading", { level: 3, name: "Parking" })).toBeTruthy();
    expect(document.title).toBe("Summer Open · VolleyXP");
  });

  it("leaves out what it doesn't have", () => {
    show({ events: [], location: null, description: null, startDate: null, endDate: null });
    expect(screen.getByText("No events have been published yet.")).toBeTruthy();
    expect(titles()).toEqual(["Events"]);
  });
});

describe("during a tournament", () => {
  const now = { state: "live" as const, live: [live(1, "e1", 1), live(2, "e1", 2), live(3, "e2", 1)], next: [{ id: "n", eventId: "e1", teams: "C vs D", event: "Event 1", round: "Final", court: "Court 1", time: null }],
    events: [event(1, { state: "live", now: "Gold · Semifinal" }), event(2, { teams: 11 }), event(3, { state: "completed", places: [{ place: 1, pool: null, name: "Net Gains", seed: 1 }] })] };

  it("leads with scores, then what is next, then where each event stands", async () => {
    const { container } = show(now);
    expect(titles()).toEqual(["Playing now", "Up next", "Events", "About", "Watch live", "Venue"]);
    expect(screen.getByText("Event · Match 1")).toBeTruthy();
    expect(screen.getByText("Court 1 · Event 1 · Final")).toBeTruthy();
    expect(card("Event 1").getByText("Gold · Semifinal · 5 teams")).toBeTruthy();
    expect(card("Event 2").getByText("Starts Sun, Jun 20 · 11 teams")).toBeTruthy();
    expect(card("Event 3").getByText("Won by Net Gains · 5 teams")).toBeTruthy();
    // Registering is for before it starts.
    expect(screen.queryByRole("button", { name: "Register" })).toBeNull();
    await expectAccessible(container);
  });

  it("moves what is next to the side on a monitor", async () => {
    h.monitor = true;
    const { container } = show({ ...now, streams: [], location: null });
    expect(titles()).toEqual(["Playing now", "Events", "About", "Up next"]);
    await expectAccessible(container);
  });

  it("puts streams after scores on a phone, and one match from each event first", async () => {
    h.wide = false;
    show(now);
    expect(titles()).toEqual(["Playing now", "Watch live", "Up next", "Events", "About", "Venue"]);
    const rows = () => within(screen.getByRole("region", { name: "Playing now" })).getAllByRole("listitem");
    expect(rows().map((r) => [/Match \d/.exec(r.textContent!)![0], r.className !== ""])).toEqual([["Match 1", false], ["Match 3", false], ["Match 2", true]]);
    await userEvent.click(screen.getByRole("button", { name: "See all 3 live matches" }));
    expect(h.push).toHaveBeenCalledWith("/tournament/t1/matches");
  });
});

describe("after a tournament", () => {
  it("leads with each event's top teams and what they won", async () => {
    const places = [{ place: 1, pool: null, name: "Novak/Bell", seed: 1 }, { place: 2, pool: null, name: "Park/Diaz", seed: null }];
    const { container } = show({ state: "completed", events: [event(1, { state: "completed", places, payouts: [{ place: 1, amount: 500 }, { place: 2, amount: 250 }] }), event(2, { state: "completed", places: [{ place: 1, pool: "Pool A", name: "Net Gains", seed: 3 }], payouts: [{ place: 1, amount: 500 }] }), event(3, { state: "published" })] });
    expect(titles()).toEqual(["Results", "About", "Watch again", "Venue"]);
    expect(card("Event 1").getByText("Champions")).toBeTruthy();
    expect(card("Event 1").getByText("Seed 1 · $500")).toBeTruthy();
    expect(card("Event 1").getByText("$250")).toBeTruthy();
    // Winning a pool isn't winning the event.
    expect(card("Event 2").getByText("Pool A winner")).toBeTruthy();
    expect(card("Event 2").getByText("Seed 3")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Share results" })).toBeTruthy();
    await expectAccessible(container);
  });
});

describe("around the page", () => {
  it("lists its events in the sidebar, and in a phone's menu", async () => {
    show();
    expect(screen.getAllByRole("link", { name: "Tournament Home", hidden: true })).toHaveLength(2);
    await userEvent.click(screen.getAllByRole("button", { name: "Events" })[0]!);
    await userEvent.click(screen.getAllByRole("link", { name: "Event 2" })[0]!);
    expect(h.push).toHaveBeenCalledWith("/event/e2");
  });

  it("opens an event with stages to its overview and a page for each", async () => {
    show({ events: [event(1, { pages: [{ id: "s1", name: "Pools" }] })] });
    await userEvent.click(screen.getAllByRole("button", { name: "Events" })[0]!);
    await userEvent.click(screen.getAllByRole("button", { name: "Event 1" })[0]!);
    await userEvent.click(screen.getAllByRole("link", { name: "Pools" })[0]!);
    expect(h.push).toHaveBeenCalledWith("/event/e1/stage/s1");
  });

  it("has a way to manage it for its owner alone", async () => {
    h.userId = "someone";
    show();
    expect(screen.queryByRole("button", { name: "Manage tournament" })).toBeNull();
    cleanup();
    h.userId = "owner";
    show();
    await userEvent.click(screen.getByRole("button", { name: "Manage tournament" }));
    expect(h.push).toHaveBeenCalledWith("/tournament/t1/manage/home");
  });

  it("copies its address where there is no share menu", async () => {
    show();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Share" }));
    await waitFor(() => expect(screen.getByText("Link copied")).toBeTruthy());
    expect(await navigator.clipboard.readText()).toBe(window.location.href);
  });

  it("says when it can't be found", async () => {
    h.tournament = undefined;
    const { container } = render(<TournamentPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Tournament not found" })).toBeTruthy();
    expect(document.title).toBe("Tournament not found · VolleyXP");
    await expectAccessible(container);
  });
});
