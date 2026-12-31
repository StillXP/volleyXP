// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { MatchesPage } from "../lib/tournamentMatches";

const h = vi.hoisted(() => ({ tournament: undefined as unknown, push: vi.fn() }));

vi.mock("next/navigation", () => ({ useParams: () => ({ id: "t1" }), useRouter: () => ({ push: h.push }) }));
vi.mock("../lib/auth-client", () => ({ authClient: { useSession: () => ({ data: null, isPending: false }) } }));
vi.mock("../lib/trpc", () => ({ trpc: { tournament: { getMatches: { useQuery: () => ({ data: h.tournament, isLoading: false }) } } } }));

import Page from "../app/tournament/[id]/matches/page";
import { expectAccessible } from "./a11y";

type Match = MatchesPage["matches"][number];
const match = (n: number, status: Match["card"]["status"], more: Partial<Match> = {}): Match => ({
  id: `m${n}`, eventId: "e1", title: `Coed · Match ${n}`, day: "2027-06-19",
  card: { shortId: `W${n}`, status, team1: { name: `Alpha ${n}`, placeholder: false, winner: status === "completed" }, team2: { name: `Beta ${n}`, placeholder: false, winner: false } }, ...more,
});
const show = (matches: Match[]) => {
  h.tournament = { id: "t1", name: "Summer Open", over: false, image: null, timeZone: null, owner: { name: "Alex Kim" }, events: [{ id: "e1", name: "Coed", pages: [] }, { id: "e2", name: "Women", pages: [] }, { id: "e3", name: "Not started", pages: [] }], matches } satisfies MatchesPage;
  return render(<Page />);
};
const sunday = { day: "2027-06-20", eventId: "e2" };
const all = [match(1, "live"), match(2, "upcoming"), match(3, "upcoming", sunday), ...[4, 5, 6, 7].map((n) => match(n, "completed"))];
const cards = () => screen.queryAllByText(/Match \d/).map((x) => Number(/\d/.exec(x.textContent!)![0]));
const choose = (name: string, option: string) => userEvent.selectOptions(screen.getByRole("combobox", { name }), option);

beforeEach(() => { h.push.mockClear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("a tournament's matches", () => {
  it("are being played, up next, then finished, under the days they start", async () => {
    const { container } = show(all);
    expect(document.title).toBe("Matches · Summer Open · VolleyXP");
    expect(screen.getAllByRole("heading", { level: 2 }).filter((x) => !x.closest("dialog")).map((x) => x.textContent)).toEqual(["Playing now", "Up next", "Finished"]);
    expect(screen.getAllByRole("heading", { level: 3 }).map((x) => x.textContent)).toEqual(["Sat, Jun 19", "Sun, Jun 20", "Sat, Jun 19"]);
    expect(cards()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(screen.getByText("1 live")).toBeTruthy();
    expect(screen.getByText("7 matches")).toBeTruthy();
    await expectAccessible(container);
  });

  it("can be narrowed by event, day and team, and shown again", async () => {
    show(all);
    // Only events with matches are offered.
    expect(within(screen.getByRole("combobox", { name: "Event" })).getAllByRole("option").map((o) => o.textContent).filter((x) => x !== "Choose one")).toEqual(["All events", "Coed", "Women"]);
    await choose("Event", "Women");
    expect(cards()).toEqual([3]);
    expect(screen.getByText("1 match")).toBeTruthy();
    await choose("Event", "All events");
    await choose("Day", "Sat, Jun 19");
    expect(cards()).toEqual([1, 2, 4, 5, 6, 7]);
    await userEvent.type(screen.getByRole("searchbox", { name: "Search teams" }), "beta 5");
    expect(cards()).toEqual([5]);
    await userEvent.type(screen.getByRole("searchbox", { name: "Search teams" }), "x");
    expect(screen.getByRole("heading", { name: "No matches found" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Show all matches" }));
    expect(cards()).toHaveLength(7);
  });

  it("open on today's while the tournament is on, and every day is a choice away", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2027, 5, 20, 9) });
    show(all);
    expect(cards()).toEqual([3]);
    await choose("Day", "All days");
    expect(cards()).toHaveLength(7);
  });

  it("show a phone the latest three results until it asks for the rest", async () => {
    show(all);
    const wideOnly = () => screen.getAllByRole("listitem").filter((x) => /Match \d/.test(x.textContent!) && x.className !== "").map((x) => /Match (\d)/.exec(x.textContent!)![1]);
    expect(wideOnly()).toEqual(["7"]);
    await userEvent.click(screen.getByRole("button", { name: "Show all 4 finished matches" }));
    expect(wideOnly()).toEqual([]);
    expect(screen.getByRole("button", { name: "Show fewer matches" })).toBeTruthy();
  });

  it("have no filters when there is nothing to choose, and say when there are none", async () => {
    show([match(1, "upcoming")]);
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
    cleanup();
    const { container } = show([]);
    expect(screen.getByRole("heading", { name: "No matches yet" })).toBeTruthy();
    expect(screen.queryByRole("searchbox")).toBeNull();
    await expectAccessible(container);
  });

  it("lead back to the tournament", async () => {
    show(all);
    await userEvent.click(screen.getAllByRole("link", { name: "Summer Open" })[0]!);
    expect(h.push).toHaveBeenLastCalledWith("/tournament/t1");
    await userEvent.click(screen.getByRole("button", { name: "Open the menu", hidden: true }));
    await userEvent.click(screen.getByRole("button", { name: "Sign in", hidden: true }));
    expect(h.push).toHaveBeenLastCalledWith("/sign-in?next=%2Ftournament%2Ft1%2Fmatches");
  });

  it("say when the tournament can't be found", () => {
    h.tournament = undefined;
    render(<Page />);
    expect(screen.getByRole("heading", { level: 1, name: "Tournament not found" })).toBeTruthy();
  });
});
