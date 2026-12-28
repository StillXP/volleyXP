// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { TeamsEvent, TeamsPage } from "../lib/tournamentTeams";

const h = vi.hoisted(() => ({ tournament: undefined as unknown, push: vi.fn() }));

vi.mock("next/navigation", () => ({ useParams: () => ({ id: "t1" }), useRouter: () => ({ push: h.push }) }));
vi.mock("../lib/auth-client", () => ({ authClient: { useSession: () => ({ data: null, isPending: false }) } }));
vi.mock("../lib/trpc", () => ({ trpc: { tournament: { getTeams: { useQuery: () => ({ data: h.tournament, isLoading: false }) } } } }));

import Page from "../app/tournament/[id]/teams/page";
import { playersText, teamsPollInterval } from "../lib/tournamentTeams";
import { CLOSED_POLL_MS, REGISTRATION_POLL_MS } from "../lib/pollInterval";
import { expectAccessible } from "./a11y";

const team = (id: string, more: Partial<TeamsEvent["teams"][number]> = {}) => ({ id, name: `Team ${id}`, waiting: false, players: 4, names: [], ...more });
const event = (id: string, name: string, teams: TeamsEvent["teams"], more: Partial<TeamsEvent> = {}): TeamsEvent => ({ id, name, status: "REGISTRATION", teamSize: 4, pages: [], teams, ...more });
const quads = event("e1", "Quads Social", [1, 2, 3, 4, 5, 6, 7, 8].map((n) => team(`Q${n}`)));
const pairs = event("e2", "Men’s Open", [team("P1", { name: "Lopez/Reyes", players: 2, names: ["Marcus Reyes", "Theo Lopez"] }), team("P2", { players: 0 })], { teamSize: 2 });
const show = (...events: TeamsEvent[]) => {
  h.tournament = { id: "t1", name: "Summer Open", status: "PUBLISHED", image: null, owner: { name: "Alex Kim" }, events } satisfies TeamsPage;
  return render(<Page />);
};
const events = () => screen.getAllByRole("heading", { level: 2 }).filter((x) => !x.closest("dialog")).map((x) => x.textContent);
const listed = (name: string) => within(screen.getByRole("region", { name })).getAllByRole("listitem").length;

beforeEach(() => { h.push.mockClear(); });
afterEach(cleanup);

describe("a tournament's teams", () => {
  it("are under their events, the first six of each until the rest are asked for", async () => {
    const { container } = show(quads, pairs, event("e3", "Juniors", []));
    expect(document.title).toBe("Teams · Summer Open · VolleyXP");
    expect(events()).toEqual(["Quads Social", "Men’s Open"]);
    expect(screen.getByText("10 teams")).toBeTruthy();
    expect(screen.getByText("Marcus Reyes, Theo Lopez")).toBeTruthy();
    expect(listed("Quads Social")).toBe(6);
    await expectAccessible(container);
    await userEvent.click(screen.getByRole("button", { name: "Show all 8 teams" }));
    expect(listed("Quads Social")).toBe(8);
    await userEvent.click(screen.getByRole("button", { name: "Show fewer teams" }));
    expect(listed("Quads Social")).toBe(6);
  });

  it("can be narrowed to an event, or by a team's or player's name", async () => {
    show(quads, pairs);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Event" }), "Quads Social");
    expect(events()).toEqual(["Quads Social"]);
    expect(listed("Quads Social")).toBe(8);
    expect(screen.queryByRole("button", { name: /^Show/ })).toBeNull();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Event" }), "All events");
    const search = screen.getByRole("searchbox", { name: "Search teams" });
    await userEvent.type(search, "theo");
    expect(events()).toEqual(["Men’s Open"]);
    expect(screen.getByText("1 team")).toBeTruthy();
    await userEvent.type(search, "x");
    expect(screen.getByRole("heading", { name: "No teams found" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Show all teams" }));
    expect(events()).toHaveLength(2);
  });

  it("offer no event to choose when only one has teams, and say when none has", async () => {
    show(quads, event("e3", "Juniors", []));
    expect(screen.queryByRole("combobox")).toBeNull();
    cleanup();
    const { container } = show(event("e3", "Juniors", []));
    expect(screen.getByRole("heading", { name: "No teams yet" })).toBeTruthy();
    expect(screen.queryByRole("searchbox")).toBeNull();
    await expectAccessible(container);
  });

  it("have a place in the navigation", () => {
    show(quads);
    const link = within(screen.getAllByRole("navigation", { name: "Tournament" }).at(-1)!).getByRole("link", { name: "Teams" });
    expect([link.getAttribute("href"), link.getAttribute("aria-current")]).toEqual(["/tournament/t1/teams", "page"]);
  });

  it("say when the tournament can't be found", () => {
    h.tournament = undefined;
    render(<Page />);
    expect(screen.getByRole("heading", { level: 1, name: "Tournament not found" })).toBeTruthy();
  });
});

describe("the line under a team", () => {
  const four = { status: "REGISTRATION", teamSize: 4 } as const;
  it.each([
    ["names a pair", { players: 2, names: ["A B", "C D"] }, { ...four, teamSize: 2 }, "A B, C D"],
    ["says when a pair needs a partner", { players: 1, names: ["A B"] }, { ...four, teamSize: 2 }, "A B · 1 of 2 players"],
    ["counts a bigger team", { players: 4 }, four, "4 players"],
    ["says how full it is", { players: 3 }, four, "3 of 4 players"],
    ["only counts once play has started", { players: 3 }, { ...four, status: "IN_PROGRESS" }, "3 players"],
    ["says who is waiting", { players: 4, waiting: true }, four, "On the waitlist"],
    ["is left out when no players are recorded", { players: 0 }, four, undefined],
  ] as const)("%s", (_what, t, e, text) => {
    expect(playersText({ waiting: false, names: [], ...t } as Parameters<typeof playersText>[0], e)).toBe(text);
  });
});

describe("checking for new teams", () => {
  it("follows the event that is changing most, and stops when nobody can join", () => {
    const every = (status: string, ...events: string[]) => teamsPollInterval({ status, events: events.map((s) => ({ status: s })) });
    expect(teamsPollInterval(undefined)).toBe(false);
    expect(every("PUBLISHED", "SEEDING", "REGISTRATION")).toBe(REGISTRATION_POLL_MS);
    expect(every("PUBLISHED", "SEEDING", "IN_PROGRESS")).toBe(CLOSED_POLL_MS);
    expect(every("PUBLISHED", "COMPLETED")).toBe(false);
    expect(every("CANCELLED", "REGISTRATION")).toBe(false);
  });
});
