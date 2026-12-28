// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const h = vi.hoisted(() => ({
  state: {} as { userId: string | null; tournament: unknown },
}));

vi.mock("next/navigation", () => ({ useParams: () => ({ id: "t1" }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));
vi.mock("../lib/auth-client", () => ({
  authClient: { useSession: () => ({ data: h.state.userId ? { user: { id: h.state.userId } } : null }) },
}));
vi.mock("../lib/trpc", () => ({
  trpc: {
    tournament: { getById: { useQuery: () => ({ data: h.state.tournament, isLoading: false, error: null }) } },
  },
}));

import TournamentPage from "../app/tournament/[id]/page";
import { expectAccessible } from "./a11y";

const OWNER = "owner";
const event = (n: number, overrides: Record<string, unknown> = {}) => ({
  id: `e${n}`,
  name: `Event ${n}`,
  teamSize: 2,
  bestOf: 3,
  entryCap: null,
  status: "DRAFT",
  _count: { teams: 0 },
  ...overrides,
});
const tournament = (overrides: Record<string, unknown> = {}) => ({
  id: "t1",
  name: "Summer Open",
  description: "Two days of beach volleyball.",
  status: "REGISTRATION",
  startDate: null,
  endDate: null,
  owner: { id: OWNER, name: "Alex Kim" },
  location: { id: "l1", name: "Riverside Park", address: "1 River Rd" },
  events: [event(1), event(2)],
  ...overrides,
});

beforeEach(() => {
  h.state = { userId: null, tournament: tournament() };
});
afterEach(cleanup);

describe("tournament page for visitors", () => {
  it("shows the tournament, its venue and its events as links", () => {
    render(<TournamentPage />);
    expect(screen.getByRole("heading", { name: "Summer Open" })).toBeTruthy();
    expect(screen.getByText("Registration")).toBeTruthy();
    expect(screen.getByText("Two days of beach volleyball.")).toBeTruthy();
    expect(screen.getByText(/Riverside Park · 1 River Rd/)).toBeTruthy();
    expect(screen.getByText("Hosted by Alex Kim")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Event 2" }).getAttribute("href")).toBe("/event/e2");
  });

  it("describes each event's format and how full it is", () => {
    h.state.tournament = tournament({
      events: [
        event(1, { bestOf: 1, teamSize: 4 }),
        event(2, { _count: { teams: 1 } }),
        event(3, { _count: { teams: 5 }, entryCap: 16, bestOf: 5 }),
      ],
    });
    render(<TournamentPage />);
    expect(screen.getByText("Single game · 4 per team · 0 teams")).toBeTruthy();
    expect(screen.getByText("Best of 3 · 2 per team · 1 team")).toBeTruthy();
    expect(screen.getByText("Best of 5 · 2 per team · 5 of 16 teams")).toBeTruthy();
  });

  it("says when there are no events", () => {
    h.state.tournament = tournament({ events: [] });
    render(<TournamentPage />);
    expect(screen.getByText("No events have been added yet.")).toBeTruthy();
  });

  it("omits the venue and description when there are none", () => {
    h.state.tournament = tournament({ location: null, description: null });
    render(<TournamentPage />);
    expect(screen.queryByText(/Riverside Park/)).toBeNull();
    expect(screen.queryByRole("heading", { name: "About" })).toBeNull();
  });

  it("shows the description formatted, under About", () => {
    h.state.tournament = tournament({ description: "# Parking\n\nLot B, or **Beach Street**." });
    render(<TournamentPage />);
    expect(screen.getByRole("heading", { level: 2, name: "About" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 3, name: "Parking" })).toBeTruthy();
    expect(screen.getByText("Beach Street").tagName).toBe("STRONG");
  });
});

describe("tournament page for the owner", () => {
  beforeEach(() => {
    h.state.userId = OWNER;
  });

  it("links to the dashboard and to where they manage it, which visitors don't see", () => {
    render(<TournamentPage />);
    expect(screen.getByRole("link", { name: "Dashboard" }).getAttribute("href")).toBe("/dashboard");
    expect(screen.getByRole("link", { name: "Manage this tournament" }).getAttribute("href")).toBe("/tournament/t1/manage/home");
    expect(screen.queryByText(/Hosted by/)).toBeNull();
    cleanup();
    h.state.userId = "someone-else";
    render(<TournamentPage />);
    expect(screen.queryByRole("link", { name: "Manage this tournament" })).toBeNull();
  });
});

describe("tournament page when it can't be loaded", () => {
  it("says so", () => {
    h.state.tournament = undefined;
    render(<TournamentPage />);
    expect(screen.getByRole("heading", { name: "Tournament not found" })).toBeTruthy();
  });
});

describe("tournament page accessibility", () => {
  it("has no violations for a visitor", async () => {
    const { container } = render(<TournamentPage />);
    expect(screen.queryAllByRole("main")).toHaveLength(0); // the root layout owns the landmark
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    await expectAccessible(container);
  });

  it("has no violations for the owner", async () => {
    h.state.userId = OWNER;
    const { container } = render(<TournamentPage />);
    await expectAccessible(container);
  });

  it("has no violations with no events, or when it can't be found", async () => {
    h.state.tournament = tournament({ events: [] });
    const first = render(<TournamentPage />);
    await expectAccessible(first.container);
    first.unmount();
    h.state.tournament = undefined;
    const second = render(<TournamentPage />);
    await expectAccessible(second.container);
  });
});

describe("tournament page title", () => {
  it("is named after the tournament, and says when it can't be found", () => {
    const first = render(<TournamentPage />);
    expect(document.title).toBe("Summer Open · VolleyXP");
    first.unmount();
    h.state.tournament = undefined;
    render(<TournamentPage />);
    expect(document.title).toBe("Tournament not found · VolleyXP");
  });
});
