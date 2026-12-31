// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { EventPage, EventPageStage } from "../lib/eventPage";

type StageMatch = EventPageStage["data"]["matches"][number];

const h = vi.hoisted(() => ({ userId: null as string | null, wide: true, monitor: false, stageId: "g", event: undefined as unknown, loading: false, push: vi.fn(), options: undefined as undefined | { refetchInterval: (query: { state: { data: unknown } }) => number | false } }));
vi.mock("next/navigation", () => ({ useParams: () => ({ id: "e1", stageId: h.stageId }), useRouter: () => ({ push: h.push }) }));
vi.mock("../lib/auth-client", () => ({ authClient: { useSession: () => ({ data: h.userId ? { user: { id: h.userId } } : null, isPending: false }) } }));
vi.mock("../lib/useWide", () => ({ useWide: (from?: string) => (from === "96rem" ? h.monitor : h.wide) }));
vi.mock("../lib/trpc", () => {
  const mutation = { useMutation: () => ({ mutate: vi.fn(), isPending: false, error: null }) };
  return {
    trpc: {
      useUtils: () => ({ event: { getPage: { invalidate: vi.fn() } }, registration: { mine: { invalidate: vi.fn() } } }),
      event: { getPage: { useQuery: (_input: unknown, options: typeof h.options) => { h.options = options; return { data: h.event, isLoading: h.loading }; } } },
      registration: { mine: { useQuery: () => ({ data: null, isLoading: false }) }, register: mutation, rename: mutation, withdraw: mutation, leave: mutation, rotateInvite: mutation },
    },
  };
});

import EventOverviewPage from "../app/event/[id]/page";
import EventStagePage from "../app/event/[id]/stage/[stageId]/page";
import { planBracket } from "../server/bracketPlan";
import { LIVE_POLL_MS, REGISTRATION_POLL_MS, WAITING_POLL_MS } from "../lib/pollInterval";
import { expectAccessible } from "./a11y";

const team = (n: number) => ({ id: `t${n}`, name: `Team ${n}`, seed: n });
const rules = { bestOf: 2, pointsToWin: 21, pointsToWinLastGame: null };
/** A stored match; sets are won by the higher score. */
const match = (id: string, a: number | null, b: number | null, sets: [number, number][], more: Partial<StageMatch> = {}): StageMatch => {
  const won = [sets.filter(([x, y]) => x > y).length, sets.filter(([x, y]) => y > x).length];
  const winner = won[0]! > won[1]! ? a : won[1]! > won[0]! ? b : null;
  return {
    id, poolId: null, bracketKey: null, status: sets.length ? "COMPLETED" : "SCHEDULED", team1Id: a ? `t${a}` : null, team2Id: b ? `t${b}` : null, team1: a ? team(a) : null, team2: b ? team(b) : null,
    winnerId: winner ? `t${winner}` : null, nextLoserMatchId: null, scheduledTime: null, court: null, rules,
    games: sets.map(([x, y], i) => ({ gameNumber: i + 1, team1Score: x, team2Score: y, winnerId: x > y ? `t${a}` : `t${b}` })), ...more,
  };
};
const stage = (id: string, name: string, type: EventPageStage["type"], more: Partial<EventPageStage["format"]> = {}, data: EventPageStage["data"] = { pools: [], matches: [] }): EventPageStage => ({
  id, name, type, tag: name.includes(" ") ? name.split(" ")[0]! : null, day: "2027-06-19", event: { id: "e1", name: "Coed" }, courts: ["Court 1"], data,
  format: { key: id, name, type, day: 1, poolSize: type === "ROUND_ROBIN" ? 4 : null, matchFormat: null, next: [], ...more },
});
const links = [{ place: 1, andBelow: false, to: "g" }, { place: 2, andBelow: false, to: "g" }, { place: 3, andBelow: false, to: "s" }];
const poolTeams = (ns: number[]) => ns.map((n, i) => ({ teamId: `t${n}`, name: `Team ${n}`, seed: i + 1 }));
/** Two pools: A is over, with a 1-1 draw, and B hasn't started. */
const played = {
  pools: [{ id: "a", name: "Pool A", teams: poolTeams([1, 4, 5]) }, { id: "b", name: "Pool B", teams: poolTeams([2, 3]) }],
  matches: [
    match("m1", 1, 4, [[21, 15], [21, 12]], { poolId: "a" }), match("m2", 4, 5, [[21, 15], [19, 21]], { poolId: "a" }), match("m3", 1, 5, [[21, 10], [21, 10]], { poolId: "a" }),
    match("m4", 2, 3, [], { poolId: "b", court: { name: "Court 2" } }),
  ],
};
/** A bracket as it is stored, with what happened in it. */
const bracket = (n: number, overrides: Record<string, Partial<StageMatch>> = {}) => {
  const side = (s: { kind: string; teamId?: string }) => (s.kind === "team" ? Number(s.teamId!.slice(1)) : null);
  return { pools: [], matches: planBracket(Array.from({ length: n }, (_, i) => team(i + 1)), "single").map((p) => ({ ...match(`x-${p.key}`, side(p.team1), side(p.team2), []), bracketKey: p.key, ...overrides[p.key] })) };
};
const win = (n: number, other: number) => ({ status: "COMPLETED" as const, winnerId: `t${n}`, team1Id: `t${n}`, team2Id: `t${other}`, team1: team(n), team2: team(other), games: [{ gameNumber: 1, team1Score: 21, team2Score: 9, winnerId: `t${n}` }] });
const over = (a: number, b: number) => ({ "r1-m1": win(a, 90 + a), "r1-m2": win(b, 90 + b), "r2-m1": win(a, b) });

const event = (more: Partial<EventPage> = {}, pages: string[] = []): EventPage => {
  const stages = more.stages ?? [stage("p", "Pools", "ROUND_ROBIN", { next: links }), stage("g", "Gold bracket", "DOUBLE_ELIM"), stage("s", "Silver bracket", "SINGLE_ELIM")];
  return {
    id: "e1", name: "Coed", description: "All levels.", status: "REGISTRATION", state: "open", teamSize: 4, entryCap: 16, rules, payouts: [{ place: 1, amount: 1500 }, { place: 2, item: "Medals" }],
    starts: "2027-06-19", ends: "2027-06-20", timeZone: null, courts: ["Court 1", "Court 2"], streams: [{ name: "Court 1 on YouTube", url: "https://youtube.com/live/a" }],
    teams: [{ ...team(1), players: 4, waiting: false }, { ...team(2), players: 3, waiting: false }, { ...team(3), players: 0, waiting: false }, { ...team(4), players: 4, waiting: true }],
    tournament: { id: "t", name: "Summer Open", image: null, status: "PUBLISHED", owner: { id: "owner", name: "Alex Kim" }, events: [{ id: "e1", name: "Coed", pages: stages.filter((s) => pages.includes(s.id)).map(({ id, name }) => ({ id, name })) }, { id: "e2", name: "Open", pages: [] }] },
    ...more, stages,
  };
};
const live = () => event({ status: "IN_PROGRESS", state: "live", stages: [stage("p", "Pools", "ROUND_ROBIN", { next: links }, played), stage("g", "Gold bracket", "SINGLE_ELIM", {}, bracket(4, { "r1-m1": { status: "IN_PROGRESS" } })), stage("s", "Silver bracket", "SINGLE_ELIM")] }, ["p", "g"]);
const show = (data: EventPage | undefined) => { h.event = data; return render(<EventOverviewPage />); };
const showStage = (id: string, data = live()) => { h.event = data; h.stageId = id; return render(<EventStagePage />); };
const titles = () => screen.getAllByRole("heading", { level: 2 }).filter((x) => !x.closest("dialog")).map((x) => x.textContent);
const card = (name: string) => within(screen.getByRole("article", { name }));

beforeEach(() => { Object.assign(h, { userId: null, wide: true, monitor: false, stageId: "g", loading: false }); h.push.mockClear(); });
afterEach(cleanup);

describe("an event before it starts", () => {
  it("says how to join, how it is played and who is in", async () => {
    const { container } = show(event());
    expect(titles()).toEqual(["About", "Format", "Teams so far", "Register a team", "Prizes"]);
    expect(screen.getByText("Registration open")).toBeTruthy();
    expect(screen.getByText("Jun 19 to 20, 2027")).toBeTruthy();
    expect(screen.getByText("Quads · 3 of 16 teams")).toBeTruthy();
    expect(card("Pools").getByText("4 pools of 4 · 2 sets to 21")).toBeTruthy();
    expect(card("Pools").getByText("1st and 2nd go to Gold, 3rd to Silver")).toBeTruthy();
    expect(card("Gold bracket").getByText("1st and 2nd in each pool")).toBeTruthy();
    expect(card("Gold bracket").getByText("Sat, Jun 19")).toBeTruthy();
    // There is nothing to see on a stage's page yet.
    expect(screen.queryByRole("button", { name: /View/ })).toBeNull();
    expect(screen.getAllByText(/players$|waitlist$/).map((x) => x.textContent)).toEqual(["4 players", "3 of 4 players", "On the waitlist"]);
    expect(screen.getByText("$1,500")).toBeTruthy();
    expect(screen.queryByText("Watch live")).toBeNull();
    expect(document.title).toBe("Coed · Summer Open · VolleyXP");
    await expectAccessible(container);
  });

  it("puts registering first on a phone", () => {
    h.wide = false;
    show(event());
    expect(titles()).toEqual(["Register a team", "About", "Format", "Prizes", "Teams so far"]);
  });

  it("doesn't guess how many pools there are without a team limit", () => {
    show(event({ entryCap: null }));
    expect(card("Pools").getByText("Pools of up to 4 · 2 sets to 21")).toBeTruthy();
    expect(screen.getByText("Quads · 3 teams")).toBeTruthy();
  });

  it("can be managed by its organizer alone, who is told while it is a draft", () => {
    show(event({ status: "DRAFT", state: "published" }));
    expect(screen.queryByRole("button", { name: "Manage event" })).toBeNull();
    cleanup();
    h.userId = "owner";
    show(event({ status: "DRAFT", state: "published" }));
    expect(screen.getByRole("button", { name: "Manage event" })).toBeTruthy();
    expect(screen.getByText("Only you can see this page until you publish the event.")).toBeTruthy();
  });

  it("offers no way to join a cancelled tournament", () => {
    const e = event();
    show({ ...e, tournament: { ...e.tournament, status: "CANCELLED" } });
    expect(screen.getByText("Cancelled")).toBeTruthy();
    expect(titles()).not.toContain("Register a team");
  });
});

describe("an event being played", () => {
  it("leads with scores, then where each stage stands", async () => {
    const { container } = show(live());
    expect(titles()).toEqual(["Playing now", "Up next", "Format", "About", "Teams", "Watch live", "Prizes"]);
    // The page is about one event, so its name isn't repeated.
    expect(within(screen.getByRole("region", { name: "Playing now" })).getByText("Gold · Semifinal")).toBeTruthy();
    expect(card("Pools").getByText("3 of 4 matches played")).toBeTruthy();
    expect(card("Gold bracket").getByText("4 teams from Pools")).toBeTruthy();
    expect(card("Silver bracket").queryByRole("button")).toBeNull();
    expect(screen.getByText("Seed 2")).toBeTruthy();
    await userEvent.click(card("Pools").getByRole("button", { name: "View pools" }));
    expect(h.push).toHaveBeenCalledWith("/event/e1/stage/p");
    await expectAccessible(container);
  });

  it("moves what is next to the side on a monitor", () => {
    h.monitor = true;
    show(live());
    expect(titles()).toEqual(["Playing now", "Format", "About", "Teams", "Up next", "Watch live", "Prizes"]);
  });

  it("puts streams after scores on a phone", () => {
    h.wide = false;
    show(live());
    expect(titles()).toEqual(["Playing now", "Watch live", "Up next", "Format", "Prizes", "About", "Teams"]);
  });

  it("lists its stages in the navigation once they have matches", () => {
    show(live());
    const nav = within(screen.getAllByRole("navigation", { name: "Tournament" }).at(-1)!);
    expect(nav.getByRole("link", { name: "Overview" }).getAttribute("aria-current")).toBe("page");
    expect(nav.getByRole("link", { name: "Gold bracket" }).getAttribute("href")).toBe("/event/e1/stage/g");
    expect(nav.queryByText("Silver bracket")).toBeNull();
    expect(nav.getByRole("link", { name: "Open" }).getAttribute("href")).toBe("/event/e2");
  });
});

describe("an event that is over", () => {
  it("leads with the main bracket's top teams and prizes, then the other bracket's", async () => {
    const e = event({ status: "COMPLETED", state: "completed", stages: [stage("p", "Pools", "ROUND_ROBIN", { next: links }), stage("g", "Gold bracket", "SINGLE_ELIM", {}, bracket(4, over(1, 2))), stage("s", "Silver bracket", "SINGLE_ELIM", {}, bracket(4, over(7, 8)))] }, ["g", "s"]);
    const { container } = show(e);
    expect(titles()).toEqual(["Results", "Format", "About", "Teams", "Watch again", "Prizes"]);
    const results = within(screen.getByRole("region", { name: "Results" }));
    expect(results.getByText("Champions")).toBeTruthy();
    expect(results.getByText("Seed 1 · $1,500")).toBeTruthy();
    expect(results.getByText("Winners")).toBeTruthy();
    expect(results.getByText("Seed 7")).toBeTruthy();
    // Third place is only for the main bracket.
    expect(results.getAllByText("3rd place")).toHaveLength(2);
    expect(card("Gold bracket").getByText("Won by Team 1")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Share results" })).toBeTruthy();
    await expectAccessible(container);
  });
});

describe("a pool stage's page", () => {
  it("shows each pool's standings with where teams go, over its results", async () => {
    const { container } = showStage("p");
    expect(titles()).toEqual(["Pool A", "Pool B"]);
    const a = within(screen.getByRole("region", { name: "Pool A" }));
    const [standings, sheet] = a.getAllByRole("table");
    expect(within(standings!).getAllByText("Gold bracket")).toHaveLength(2);
    // Silver has no page yet, so it is only named.
    expect(within(standings!).getByText("Silver bracket").closest("a")).toBeNull();
    expect(within(sheet!).queryByText("Gold bracket")).toBeNull();
    expect(within(sheet!).getByText("Team 4 drew with Team 5, 1 set to 1")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Pool B" })).queryByText("Gold bracket")).toBeNull();
    await userEvent.click(within(standings!).getByRole("link", { name: "Team 1 advances to Gold bracket" }));
    expect(h.push).toHaveBeenCalledWith("/event/e1/stage/g");
    await expectAccessible(container);
  });

  it("opens a result's match with its sets", async () => {
    showStage("p");
    await userEvent.click(screen.getByRole("button", { name: /Team 1 won against Team 4/ }));
    const dialog = within(screen.getByRole("dialog", { name: "Team 1 vs Team 4" }));
    expect(dialog.getByText("Pool A")).toBeTruthy();
    expect(dialog.getByText("15")).toBeTruthy();
  });

  it("opens the first pool on a phone, with a short list of its standings", async () => {
    h.wide = false;
    const { container } = showStage("p");
    expect(screen.getByRole("button", { name: "Pool A" }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("button", { name: "Pool B" }).getAttribute("aria-expanded")).toBe("false");
    const rows = within(screen.getByRole("list", { name: "Pool A standings" })).getAllByRole("listitem");
    expect(rows.map((r) => /Team \d/.exec(r.textContent!)![0])).toEqual(["Team 1", "Team 4", "Team 5"]);
    // The short list has no room for it, so the results say where each team goes.
    expect(within(screen.getByRole("table")).getAllByText("Gold bracket")).toHaveLength(2);
    await expectAccessible(container);
  });
});

describe("a bracket's page", () => {
  it("shows what is on and next, then the bracket, and leads to the other stages", async () => {
    const { container } = showStage("g");
    expect(titles()).toEqual(["Playing now and next", "Bracket"]);
    expect(screen.getByText("4 teams · Single elimination · 2 sets to 21")).toBeTruthy();
    expect(document.title).toBe("Gold bracket · Coed · VolleyXP");
    await expectAccessible(container);
    const crumbs = within(screen.getByRole("navigation", { name: "Breadcrumbs" }));
    await userEvent.click(crumbs.getByRole("button", { name: /Gold bracket/ }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Pools" }));
    expect(h.push).toHaveBeenCalledWith("/event/e1/stage/p");
  });

  it("leaves out what is next once it is over", () => {
    showStage("g", event({ status: "COMPLETED", state: "completed", stages: [stage("g", "Bracket", "SINGLE_ELIM", {}, bracket(4, over(1, 2)))] }, ["g"]));
    expect(titles()).toEqual(["Bracket"]);
  });
});

describe("either page", () => {
  it("says when a stage has no matches, and the way back", async () => {
    showStage("s");
    expect(screen.getByText("No matches yet")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Go to the event" }));
    expect(h.push).toHaveBeenCalledWith("/event/e1");
  });

  it("says when it is loading, or there is no such event", () => {
    h.loading = true;
    show(undefined);
    expect(screen.getByText("Loading event…")).toBeTruthy();
    cleanup();
    h.loading = false;
    show(undefined);
    expect(screen.getByRole("heading", { name: "Event not found" })).toBeTruthy();
  });

  it("checks again as often as things change", () => {
    show(event());
    const every = (data: unknown) => h.options!.refetchInterval({ state: { data } });
    expect(every(undefined)).toBe(false);
    expect(every(event())).toBe(REGISTRATION_POLL_MS);
    expect(every(live())).toBe(LIVE_POLL_MS);
    expect(every({ ...live(), stages: [] })).toBe(WAITING_POLL_MS);
    expect(every({ ...live(), state: "completed" })).toBe(false);
  });
});
