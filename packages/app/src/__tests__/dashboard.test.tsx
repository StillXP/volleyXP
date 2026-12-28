// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { MyResult, MyTournaments, PlayingTeam, RunTournament } from "../lib/dashboard";

const h = vi.hoisted(() => ({
  push: vi.fn(),
  refetch: vi.fn(),
  mine: undefined as unknown,
  results: undefined as unknown,
  error: null as { data: { code: string } } | null,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: h.push }) }));
vi.mock("../lib/trpc", () => ({
  trpc: {
    tournament: {
      getMine: { useQuery: () => ({ data: h.mine, error: h.error, refetch: h.refetch }) },
      getMyResults: { useQuery: () => ({ data: h.results, error: null, refetch: h.refetch }) },
      create: { useMutation: () => ({ mutateAsync: vi.fn(), reset: vi.fn(), isPending: false, error: null }) },
    },
    location: { listMine: { useQuery: () => ({ data: [] }) } },
  },
}));

import DashboardPage from "../app/dashboard/page";
import { expectAccessible } from "./a11y";

const run = (over: Partial<RunTournament> = {}): RunTournament => ({
  id: "t1", name: "Summer Sand Classic", state: "live", startDate: "2027-06-19", endDate: "2027-06-20", venue: "Ocean Beach Courts",
  events: [{ id: "e1", name: "Men’s Open", teamSize: 2, entryCap: 16, status: "IN_PROGRESS", state: "live", firstDay: 1, stages: [], teams: 16, waiting: 0, winner: null, now: null, confirm: { stageId: "s2", from: ["Pools"], teams: 8, problem: false } }],
  ...over,
});
const team: PlayingTeam = {
  id: "tm1", name: "Side Out", state: "waiting", line: 2, players: 4, teammates: ["A", "B", "C"], event: { id: "e9", name: "Coed Quads", teamSize: 4 },
  tournament: "Fall League", startDate: "2027-09-12", endDate: "2027-09-12", venue: "Riverside Gym", match: null, record: { wins: 0, losses: 0, draws: 0 },
};
const result = (n: number): MyResult => ({ eventId: `r${n}`, event: "Men’s Open", tournament: `Bay Bash ${n}`, day: "2027-05-16", teammates: ["Theo Lopez"], place: n, teams: 32, record: { wins: 6, losses: 1, draws: 0 } });
const mine = (over: Partial<MyTournaments> = {}) => {
  h.mine = { running: [], past: [], teams: [], ...over } satisfies MyTournaments;
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  h.error = null;
  h.results = [];
  mine();
});
afterEach(cleanup);

describe("the dashboard", () => {
  it("offers a new account a tournament to make", async () => {
    const { container } = render(<DashboardPage />);
    expect(document.title).toBe("Your tournaments · VolleyXP");
    expect(screen.getByRole("heading", { level: 1, name: "Your tournaments" })).toBeTruthy();
    expect(screen.queryByRole("tab")).toBeNull();
    await expectAccessible(container);
    await userEvent.click(screen.getByRole("button", { name: "New tournament" }));
    expect(await screen.findByRole("dialog", { name: "New tournament" })).toBeTruthy();
  });

  it("leads an organizer to what needs them", async () => {
    mine({ running: [run()] });
    const { container } = render(<DashboardPage />);
    const row = screen.getByRole("link", { name: /Men’s Open.*Needs you/ });
    expect(row.getAttribute("href")).toBe("/event/e1/manage/format/s2");
    await userEvent.click(row);
    expect(h.push).toHaveBeenCalledWith("/event/e1/manage/format/s2");
    await userEvent.click(within(screen.getByRole("article", { name: "Summer Sand Classic" })).getByRole("button", { name: "Manage" }));
    expect(h.push).toHaveBeenCalledWith("/tournament/t1/manage/home");
    await expectAccessible(container);
  });

  it("has no public page to open for a draft, and offers its first event", async () => {
    mine({ running: [run({ state: "draft", startDate: null, endDate: null, venue: null, events: [] })] });
    render(<DashboardPage />);
    expect(screen.getByText("No dates yet")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "View page" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Add an event" }));
    expect(h.push).toHaveBeenCalledWith("/tournament/t1/manage/events");
  });

  it("keeps New tournament with organizing, and opens on the view used last", async () => {
    mine({ running: [run()], teams: [team] });
    const { container } = render(<DashboardPage />);
    expect(screen.getByRole("button", { name: "New tournament" })).toBeTruthy();
    await userEvent.click(screen.getByRole("tab", { name: "Playing" }));
    expect(screen.queryByRole("button", { name: "New tournament" })).toBeNull();
    expect(screen.getByText("2nd in line for a spot")).toBeTruthy();
    await expectAccessible(container);
    cleanup();
    render(<DashboardPage />);
    expect(screen.getByRole("tab", { name: "Playing" }).getAttribute("aria-selected")).toBe("true");
  });

  it("says so in Playing when an organizer is on no team", async () => {
    mine({ running: [run()] });
    render(<DashboardPage />);
    await userEvent.click(screen.getByRole("tab", { name: "Playing" }));
    expect(screen.getByRole("heading", { name: "No teams yet" })).toBeTruthy();
  });

  it("shows a player their results, each leading to its event, and a way to run their own", async () => {
    h.results = [1, 2, 3, 5, 9].map(result);
    const { container } = render(<DashboardPage />);
    expect(screen.queryByRole("tab")).toBeNull();
    const list = screen.getByRole("list", { name: "Results" });
    expect(within(list).getAllByRole("link")).toHaveLength(4);
    const first = within(list).getByRole("link", { name: /Bay Bash 1.*May 16, 2027 · Men’s Open · with Theo Lopez.*1st of 32.*6 wins, 1 loss/ });
    expect(first.getAttribute("href")).toBe("/event/r1");
    await userEvent.click(screen.getByRole("button", { name: "Show all 5 results" }));
    expect(within(list).getAllByRole("link")).toHaveLength(5);
    expect(screen.getByRole("heading", { name: "Run your own" })).toBeTruthy();
    await expectAccessible(container);
  });

  it("asks people who are signed out to sign in, and comes back here", async () => {
    h.mine = undefined;
    h.error = { data: { code: "UNAUTHORIZED" } };
    render(<DashboardPage />);
    await userEvent.click(within(screen.getByRole("alert")).getByRole("button", { name: "Sign in" }));
    expect(h.push).toHaveBeenCalledWith("/sign-in?next=%2Fdashboard");
  });

  it("can try again when it couldn't load", async () => {
    h.mine = undefined;
    h.error = { data: { code: "INTERNAL_SERVER_ERROR" } };
    const { container } = render(<DashboardPage />);
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(h.refetch).toHaveBeenCalledTimes(2);
    await expectAccessible(container);
  });
});
