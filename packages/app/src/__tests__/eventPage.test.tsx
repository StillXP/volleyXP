// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({
  state: {} as {
    userId: string | null;
    event: unknown;
    teams: unknown[];
    matches: unknown[];
    mine: unknown;
  },
  registerTeam: vi.fn(),
  // The options the page passes when it asks for the event and its teams.
  eventOptions: undefined as undefined | { refetchInterval?: (query: { state: { data: unknown } }) => number | false },
  teamsOptions: undefined as undefined | { refetchInterval?: number | false },
  // The options the page passes when it asks for the bracket's matches.
  matchOptions: undefined as undefined | { enabled?: boolean; refetchInterval?: (query: { state: { data: unknown } }) => number | false },
}));

const query = (data: unknown) => ({ data, isLoading: false, error: null });
const mutation = (mutate: unknown) => ({ mutate, isPending: false, error: null });

vi.mock("next/navigation", () => ({ useParams: () => ({ id: "e1" }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));
vi.mock("../lib/auth-client", () => ({
  authClient: { useSession: () => ({ data: h.state.userId ? { user: { id: h.state.userId } } : null }) },
}));
vi.mock("../lib/trpc", () => {
  const invalidate = { invalidate: vi.fn() };
  return {
    trpc: {
      useUtils: () => ({ event: { getById: invalidate }, team: { getByEvent: invalidate }, match: { getByStage: invalidate }, registration: { mine: invalidate } }),
      event: {
        getById: {
          useQuery: (_input: unknown, options: typeof h.eventOptions) => {
            h.eventOptions = options;
            return query(h.state.event);
          },
        },
      },
      registration: {
        mine: { useQuery: () => query(h.state.mine) },
        register: { useMutation: () => mutation(h.registerTeam) },
        rename: { useMutation: () => mutation(vi.fn()) },
        withdraw: { useMutation: () => mutation(vi.fn()) },
        leave: { useMutation: () => mutation(vi.fn()) },
        rotateInvite: { useMutation: () => mutation(vi.fn()) },
      },
      team: {
        getByEvent: {
          useQuery: (_input: unknown, options: typeof h.teamsOptions) => {
            h.teamsOptions = options;
            return query(h.state.teams);
          },
        },
      },
      match: {
        getByStage: {
          useQuery: (_input: unknown, options: typeof h.matchOptions) => {
            h.matchOptions = options;
            return query(h.state.matches);
          },
        },
      },
    },
  };
});

import { planBracket } from "../server/bracketPlan";
import EventPage from "../app/event/[id]/page";
import { expectAccessible } from "./a11y";

const OWNER = "owner";
const team = (n: number) => ({ id: `t${n}`, name: `Team ${n}`, seed: n, status: "REGISTERED", members: [] as unknown[] });
const event = (stages: unknown[] = []) => ({
  id: "e1",
  name: "Mixed Doubles",
  bestOf: 3,
  pointsToWin: 25,
  pointsToWinLastGame: 15,
  teamSize: 2,
  status: "DRAFT",
  tournament: { id: "t", name: "Summer Open", ownerId: OWNER },
  stages,
  courts: [],
});

/** Matches as they are stored. */
const stored = (n: number, format: "single" | "double", overrides: Record<string, object> = {}) => {
  const teams = Array.from({ length: n }, (_, i) => team(i + 1));
  const side = (s: { kind: string; teamId?: string }) => (s.kind === "team" ? teams.find((t) => t.id === s.teamId)! : null);
  return planBracket(teams, format).map((p) => ({
    id: `stored-${p.key}`,
    bracketKey: p.key,
    status: "SCHEDULED",
    team1: side(p.team1),
    team2: side(p.team2),
    team1Id: side(p.team1)?.id ?? null,
    team2Id: side(p.team2)?.id ?? null,
    winnerId: null,
    scheduledTime: null,
    court: null,
    games: [],
    rules: { bestOf: 3, pointsToWin: 25, pointsToWinLastGame: 15 },
    ...overrides[p.key],
  }));
};

beforeEach(() => {
  h.state = { userId: null, event: event(), teams: [], matches: [], mine: null };
  vi.clearAllMocks();
});
afterEach(cleanup);

describe("event page before a bracket exists", () => {
  it("takes sign-ups for an event whose bracket is planned but not made", () => {
    h.state.event = { ...event([{ id: "s1", name: "Bracket", type: "DOUBLE_ELIM", order: 0 }]), status: "REGISTRATION" };
    h.state.teams = [team(1)];
    render(<EventPage />);
    expect(screen.getByRole("heading", { name: "Teams" })).toBeTruthy();
    expect(screen.getByText("Registration open")).toBeTruthy();
    expect(screen.getByText("The bracket hasn't been made yet.")).toBeTruthy();
  });

  it("tells the organizer when nobody else can see it", () => {
    const note = "Only you can see this page until you publish the event.";
    h.state.userId = OWNER;
    const draft = render(<EventPage />);
    expect(screen.getByText(note)).toBeTruthy();
    draft.unmount();
    h.state.event = { ...event(), status: "PUBLISHED" };
    render(<EventPage />);
    expect(screen.queryByText(note)).toBeNull();
  });

  it.each([["a signed-out visitor", null], ["someone else", "someone-else"], ["the organizer", OWNER]])("shows %s the teams, and only the organizer where to manage it", (_who, userId) => {
    h.state.userId = userId;
    h.state.teams = [team(1), team(2)];
    render(<EventPage />);
    expect(screen.getByRole("heading", { name: "Mixed Doubles" })).toBeTruthy();
    expect(screen.getByText("Doubles")).toBeTruthy();
    expect(screen.getByText("Team 1")).toBeTruthy();
    expect(screen.getByText("The bracket hasn't been made yet.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Manage this event" })?.getAttribute("href")).toBe(userId === OWNER ? "/event/e1/manage/format" : undefined);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("marks withdrawn teams and doesn't count them", () => {
    h.state.teams = [team(1), team(2), { ...team(3), status: "WITHDRAWN" }];
    render(<EventPage />);
    expect(screen.getByText("Withdrawn")).toBeTruthy();
    expect(screen.getByText("2 teams")).toBeTruthy();
  });
});

describe("event page with a bracket", () => {
  const withBracket = (type: "SINGLE_ELIM" | "DOUBLE_ELIM", matches: unknown[]) => {
    h.state.event = event([{ id: "s1", type }]);
    h.state.matches = matches;
  };

  it("draws the stored bracket, with a finished match's result carried into the next round", () => {
    withBracket(
      "SINGLE_ELIM",
      stored(4, "single", {
        "r1-m1": {
          status: "COMPLETED",
          winnerId: "t1",
          games: [
            { gameNumber: 1, team1Score: 25, team2Score: 18, winnerId: "t1" },
            { gameNumber: 2, team1Score: 25, team2Score: 20, winnerId: "t1" },
          ],
        },
      })
    );
    render(<EventPage />);
    expect(screen.getByRole("heading", { name: "Bracket" })).toBeTruthy();
    expect(screen.getByText("Single elimination")).toBeTruthy();
    expect(screen.getByRole("treeitem", { name: /^Semifinal - W1: .*Completed, 2 to 0 in sets, won by Team 1/ })).toBeTruthy();
    // Seed 1 won, so it shows in its first match and in the final it advanced to.
    expect(screen.getAllByText("Team 1").length).toBeGreaterThanOrEqual(2);
  });

  it("draws a double-elimination bracket with its grand final", () => {
    withBracket("DOUBLE_ELIM", stored(4, "double"));
    render(<EventPage />);
    expect(screen.getByText("Double elimination")).toBeTruthy();
    expect(screen.getAllByText(/Grand Final/i).length).toBeGreaterThan(0);
  });

  it("shows a live match's court", () => {
    withBracket("SINGLE_ELIM", stored(4, "single", { "r1-m1": { status: "IN_PROGRESS", court: { name: "Net 2" } } }));
    render(<EventPage />);
    expect(screen.getByRole("treeitem", { name: /^Semifinal - W1: .*Live, Net 2/ })).toBeTruthy();
  });

  it("ignores pool-play stages when looking for the bracket", () => {
    h.state.event = event([{ id: "p", type: "POOL_PLAY" }]);
    render(<EventPage />);
    expect(screen.getByText("The bracket hasn't been made yet.")).toBeTruthy();
  });
});

describe("event page match details", () => {
  /** Opens a match by its short id on the card, such as "W1". */
  const openMatch = (shortId: string) => userEvent.click(screen.getByRole("treeitem", { name: new RegExp(`- ${shortId}:`) }));

  beforeEach(() => {
    h.state.event = event([{ id: "s1", type: "SINGLE_ELIM" }]);
    h.state.matches = stored(4, "single");
  });

  it.each([
    ["the organizer", OWNER],
    ["a signed-out visitor", null],
  ])("shows %s the match, with nothing to change", async (_label, userId) => {
    h.state.userId = userId;
    render(<EventPage />);
    await openMatch("W1");
    expect(within(screen.getByRole("dialog")).getAllByText("Team 1").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /score|point/i })).toBeNull();
  });
});

describe("event page live updates", () => {
  const withBracket = (matches: unknown[]) => {
    h.state.event = event([{ id: "s1", type: "SINGLE_ELIM" }]);
    h.state.matches = matches;
  };
  const interval = (matches: unknown) => h.matchOptions!.refetchInterval!({ state: { data: matches } });

  it("refreshes the matches on a schedule that follows what is happening", () => {
    withBracket(stored(4, "single"));
    render(<EventPage />);
    expect(h.matchOptions!.enabled).toBe(true);
    expect(interval(stored(4, "single"))).toBe(15_000); // none live yet
    expect(interval(stored(4, "single", { "r1-m1": { status: "IN_PROGRESS" } }))).toBe(3_000);
    expect(interval(stored(4, "single").map((m) => ({ ...m, status: "COMPLETED" })))).toBe(false);
    expect(interval(undefined)).toBe(false);
  });

  it("doesn't ask for matches before there is a bracket", () => {
    render(<EventPage />);
    expect(h.matchOptions!.enabled).toBe(false);
  });

  it("tells viewers the page updates itself while a match is live", () => {
    withBracket(stored(4, "single", { "r1-m1": { status: "IN_PROGRESS" } }));
    render(<EventPage />);
        expect(screen.getByText(/Scores update automatically/)).toBeTruthy();
  });

  it.each([
    ["nothing has started", stored(4, "single")],
    ["everything has finished", stored(4, "single").map((m) => ({ ...m, status: "COMPLETED" }))],
  ])("says nothing about live updates when %s", (_label, matches) => {
    withBracket(matches);
    render(<EventPage />);
    expect(screen.queryByText(/Scores update automatically/)).toBeNull();
  });
});

describe("event page when the event can't be loaded", () => {
  it("says so", () => {
    h.state.event = undefined;
    render(<EventPage />);
    expect(screen.getByRole("heading", { name: "Event not found" })).toBeTruthy();
  });
});

describe("event page accessibility", () => {
  // The root layout owns the main landmark, so a page must not add a second one.
  const oneMain = () => {
    expect(screen.queryAllByRole("main")).toHaveLength(0);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  };

  it("has no violations for the owner before a bracket exists", async () => {
    h.state.userId = OWNER;
    h.state.teams = [team(1), team(2), { ...team(3), status: "WITHDRAWN" }];
    const { container } = render(<EventPage />);
    oneMain();
    await expectAccessible(container);
  });

  it("has no violations for a visitor before a bracket exists", async () => {
    h.state.teams = [team(1), team(2)];
    const { container } = render(<EventPage />);
    oneMain();
    await expectAccessible(container);
  });

  it("has no violations with a single-elimination bracket, a live match and a finished one", async () => {
    h.state.event = event([{ id: "s1", type: "SINGLE_ELIM" }]);
    h.state.matches = stored(4, "single", {
      "r1-m1": { status: "COMPLETED", winnerId: "t1", games: [{ gameNumber: 1, team1Score: 25, team2Score: 18, winnerId: "t1" }] },
      "r1-m2": { status: "IN_PROGRESS", court: { name: "Net 2" } },
    });
    const { container } = render(<EventPage />);
    oneMain();
    await expectAccessible(container);
  });

  it("has no violations with a double-elimination bracket", async () => {
    h.state.event = event([{ id: "s1", type: "DOUBLE_ELIM" }]);
    h.state.matches = stored(4, "double");
    const { container } = render(<EventPage />);
    await expectAccessible(container);
  });

  it("has no violations with a match open", async () => {
    h.state.userId = OWNER;
    h.state.event = event([{ id: "s1", type: "SINGLE_ELIM" }]);
    h.state.matches = stored(4, "single");
    const { container } = render(<EventPage />);
    await userEvent.click(screen.getByRole("treeitem", { name: /- W1:/ }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    await expectAccessible(container);
  });

  it("has no violations when the event can't be found", async () => {
    h.state.event = undefined;
    const { container } = render(<EventPage />);
    await expectAccessible(container);
  });
});

describe("event page registration", () => {
  const withStatus = (status: string) => { h.state.event = { ...event(), status }; };
  const member = (id: string, name: string, role = "PLAYER") => ({ role, user: { id, name } });
  const selfRegistered = (n: number, members: unknown[], status = "REGISTERED") => ({ ...team(n), name: `Kim ${n}`, status, members });
  const ownTeam = () => ({ role: "CAPTAIN", inviteCode: "abc", team: { id: "t1", name: "Kim", status: "REGISTERED", usesDefaultName: true, members: [member("u9", "Alex Kim", "CAPTAIN")] } });

  describe("what visitors see", () => {
    it("tells everyone when registration is open or closed", () => {
      withStatus("REGISTRATION");
      const first = render(<EventPage />);
      expect(screen.getByText("Registration open")).toBeTruthy();
      first.unmount();
      withStatus("SEEDING");
      render(<EventPage />);
      expect(screen.getByText("Registration closed")).toBeTruthy();
    });

    it("sends a signed-out visitor to sign in and come back", () => {
      withStatus("REGISTRATION");
      render(<EventPage />);
      expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/sign-in?next=%2Fevent%2Fe1");
    });

    it("lets a signed-in person register a team", async () => {
      h.state.userId = "u9";
      withStatus("REGISTRATION");
      render(<EventPage />);
      await userEvent.click(screen.getByRole("button", { name: "Register team" }));
      expect(h.registerTeam).toHaveBeenCalledWith({ eventId: "e1" });
    });

    it("shows a person their own team once they have one", () => {
      h.state.userId = "u9";
      withStatus("REGISTRATION");
      h.state.mine = ownTeam();
      render(<EventPage />);
      expect(screen.getByRole("heading", { name: "Your team" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Register team" })).toBeNull();
    });
  });

  describe("the teams", () => {
    it("shows who is on each team and which still need players", () => {
      h.state.teams = [
        selfRegistered(1, [member("u1", "Alex Kim", "CAPTAIN")]),
        selfRegistered(2, [member("u2", "Sam Lopez", "CAPTAIN"), member("u3", "Ira Reid")]),
      ];
      render(<EventPage />);
      expect(screen.getByText("Alex Kim")).toBeTruthy();
      expect(screen.getByText("Sam Lopez, Ira Reid")).toBeTruthy();
      expect(screen.getAllByText("Needs 1 more player")).toHaveLength(1);
    });

  });

  describe("keeping up while people sign up", () => {
    it("refreshes the teams every so often while registration is open, and not otherwise", () => {
      withStatus("REGISTRATION");
      const open = render(<EventPage />);
      expect(h.teamsOptions?.refetchInterval).toBe(15_000);
      open.unmount();
      withStatus("DRAFT");
      render(<EventPage />);
      expect(h.teamsOptions?.refetchInterval).toBe(false);
    });

    it("refreshes the event itself on a schedule that follows its status", () => {
      render(<EventPage />);
      const interval = (status: string | undefined) => h.eventOptions!.refetchInterval!({ state: { data: status ? { status } : undefined } });
      expect(interval("REGISTRATION")).toBe(15_000);
      expect(interval("SEEDING")).toBe(30_000);
      expect(interval("DRAFT")).toBe(false);
      expect(interval("IN_PROGRESS")).toBe(false);
      expect(interval(undefined)).toBe(false);
    });
  });

  describe("accessibility", () => {
    it.each([
      ["a signed-out visitor to an open event", { userId: null, status: "REGISTRATION" }],
      ["a signed-in person with no team", { userId: "u9", status: "REGISTRATION" }],
      ["the organizer of a draft", { userId: OWNER, status: "DRAFT" }],
    ])("has no violations for %s", async (_label, { userId, status }) => {
      h.state.userId = userId;
      withStatus(status);
      h.state.teams = [
        selfRegistered(1, [member("u1", "Alex Kim", "CAPTAIN")]),
        selfRegistered(2, [member("a", "A", "CAPTAIN"), member("b", "B")], "WAITLISTED"),
      ];
      const { container } = render(<EventPage />);
      await expectAccessible(container);
    });

    it("has no violations for a captain looking at their own team", async () => {
      h.state.userId = "u9";
      withStatus("REGISTRATION");
      h.state.mine = ownTeam();
      const { container } = render(<EventPage />);
      await expectAccessible(container);
    });
  });
});

describe("event page title", () => {
  it("names the event and its tournament, and says when it can't be found", () => {
    const first = render(<EventPage />);
    expect(document.title).toBe("Mixed Doubles · Summer Open · VolleyXP");
    first.unmount();
    h.state.event = undefined;
    render(<EventPage />);
    expect(document.title).toBe("Event not found · VolleyXP");
  });
});
