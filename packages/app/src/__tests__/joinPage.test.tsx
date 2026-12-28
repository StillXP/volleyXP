// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({
  userId: null as string | null,
  invite: {} as { data?: unknown; isLoading: boolean },
  mine: undefined as unknown,
  joinError: null as { message: string } | null,
  join: vi.fn(),
  signUp: vi.fn(),
  push: vi.fn(),
  inviteOptions: undefined as undefined | { retry?: boolean },
}));

vi.mock("next/navigation", () => ({ useParams: () => ({ code: "CODE-abc_123" }), useRouter: () => ({ push: h.push }) }));
vi.mock("../lib/auth-client", () => ({
  authClient: { useSession: () => ({ data: h.userId ? { user: { id: h.userId } } : null }), signUp: { email: h.signUp } },
}));
vi.mock("../lib/trpc", () => ({
  trpc: {
    registration: {
      getInvite: {
        useQuery: (_input: unknown, options: typeof h.inviteOptions) => {
          h.inviteOptions = options;
          return h.invite;
        },
      },
      mine: { useQuery: (_input: unknown, { enabled }: { enabled: boolean }) => ({ data: enabled ? h.mine : undefined }) },
      join: { useMutation: () => ({ mutateAsync: h.join, isPending: false, error: h.joinError }) },
    },
  },
}));

import JoinPage from "../app/join/[code]/page";
import { expectAccessible } from "./a11y";

const preview = (overrides: Record<string, unknown> = {}) => ({
  team: { id: "tm1", name: "Kim", players: [{ name: "Alex Kim", captain: true }, { name: "Sam Lopez", captain: false }] },
  spotsLeft: 1,
  registrationOpen: true,
  event: { id: "e1", name: "Mixed Doubles", tournament: { name: "Summer Open", startDate: "2027-06-19", endDate: "2027-06-20", venue: "Ocean Beach Courts", image: "https://files.test/a.jpg" } },
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.userId = null;
  h.invite = { data: preview(), isLoading: false };
  h.joinError = null;
  h.mine = null;
  h.join.mockResolvedValue({ teamId: "tm1", eventId: "e1" });
  h.signUp.mockResolvedValue({ error: null });
});
afterEach(cleanup);

describe("join page", () => {
  it("says who invited you, to what, when and where, and who is on the team", async () => {
    const { container } = render(<JoinPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Join Kim" })).toBeTruthy();
    for (const text of ["Alex Kim invited you to play Mixed Doubles in Summer Open.", "Jun 19 to 20, 2027", "Ocean Beach Courts", "1 spot left", "1 open spot"]) expect(screen.getByText(text)).toBeTruthy();
    expect(within(screen.getByRole("list", { name: "Players" })).getAllByRole("listitem")).toHaveLength(2);
    expect(container.querySelector("img")?.getAttribute("src")).toBe("https://files.test/a.jpg");
    await userEvent.click(screen.getByRole("button", { name: "See the event" }));
    expect(h.push).toHaveBeenCalledWith("/event/e1");
  });

  it("copes with more spots, no captain, and a tournament with little filled in", () => {
    h.invite = { data: preview({ spotsLeft: 3, team: { id: "tm1", name: "Kim", players: [] }, event: { id: "e1", name: "Mixed Doubles", tournament: { name: "Summer Open", startDate: null, endDate: null, venue: null, image: null } } }), isLoading: false };
    const { container } = render(<JoinPage />);
    expect(screen.getByText("3 spots left")).toBeTruthy();
    expect(screen.getByText("You’re invited to play Mixed Doubles in Summer Open.")).toBeTruthy();
    expect(container.querySelector("img")).toBeNull();
  });

  it("titles the tab after the team", () => {
    render(<JoinPage />);
    expect(document.title).toBe("Join Kim · VolleyXP");
  });

  it("doesn't retry a link that is not valid", () => {
    render(<JoinPage />);
    expect(h.inviteOptions).toEqual({ retry: false });
  });

  describe("signed out", () => {
    it("joins once there is an account, then opens the event", async () => {
      const { container } = render(<JoinPage />);
      await userEvent.click(screen.getByRole("button", { name: "Join Kim" }));
      const dialog = within(screen.getByRole("dialog", { name: "Join Kim" }));
      await expectAccessible(container);
      expect(h.join).not.toHaveBeenCalled();
      await userEvent.type(dialog.getByLabelText(/^First name/), "Ada");
      await userEvent.type(dialog.getByLabelText(/^Last name/), "Lovelace");
      await userEvent.type(dialog.getByLabelText(/^Email/), "ada@example.com");
      await userEvent.type(dialog.getByLabelText(/^Password/, { selector: "input" }), "long enough{Enter}");
      await waitFor(() => expect(h.push).toHaveBeenCalledWith("/event/e1"));
      expect(h.signUp).toHaveBeenCalledTimes(1);
      expect(h.join).toHaveBeenCalledWith({ code: "CODE-abc_123" });
    });
  });

  describe("signed in", () => {
    beforeEach(() => { h.userId = "u9"; });

    it("joins the team, then opens its event", async () => {
      render(<JoinPage />);
      await userEvent.click(screen.getByRole("button", { name: "Join Kim" }));
      expect(h.join).toHaveBeenCalledWith({ code: "CODE-abc_123" });
      expect(h.push).toHaveBeenCalledWith("/event/e1");
    });

    it("says so when they are on another team in the event, and leads to it", async () => {
      h.mine = { team: { id: "tm2", name: "Lopez/Reyes" } };
      render(<JoinPage />);
      expect(screen.getByText(/already on Lopez\/Reyes in this event/)).toBeTruthy();
      expect(screen.queryByRole("button", { name: /^Join/ })).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: "See your team" }));
      expect(h.push).toHaveBeenCalledWith("/event/e1");
    });

    it("says so when they are on this one", () => {
      h.mine = { team: { id: "tm1", name: "Kim" } };
      render(<JoinPage />);
      expect(screen.getByText("You’re on this team.")).toBeTruthy();
    });

    it("shows why joining failed", () => {
      h.joinError = { message: "You're already on a team in this event" };
      render(<JoinPage />);
      expect(screen.getByRole("alert").textContent).toBe("You're already on a team in this event");
    });
  });

  describe("when joining isn't possible", () => {
    it.each([
      ["registration is closed", { registrationOpen: false }, /Registration is closed/],
      ["the team is full", { spotsLeft: 0 }, /no room left/],
    ])("says so when %s, signed in or not", (_label, overrides, message) => {
      h.invite = { data: preview(overrides), isLoading: false };
      for (const userId of [null, "u9"]) {
        h.userId = userId;
        const { unmount } = render(<JoinPage />);
        expect(screen.getByText(message)).toBeTruthy();
        expect(screen.queryByRole("button", { name: /Join/ })).toBeNull();
        unmount();
      }
    });

    it("says a full team is full", () => {
      h.invite = { data: preview({ spotsLeft: 0 }), isLoading: false };
      render(<JoinPage />);
      expect(screen.getByText("Team full")).toBeTruthy();
      expect(screen.getByText(/Ask Alex Kim/)).toBeTruthy();
    });
  });

  it("explains an invite link that is not valid", async () => {
    h.invite = { data: undefined, isLoading: false };
    render(<JoinPage />);
    expect(screen.getByRole("heading", { level: 1, name: "This invite link isn’t valid" })).toBeTruthy();
    expect(screen.getByText(/withdrawn, or the captain made a new link/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "See all tournaments" }));
    expect(h.push).toHaveBeenCalledWith("/");
    expect(document.title).toBe("Invite link not valid · VolleyXP");
  });

  it("says when it is loading", () => {
    h.invite = { data: undefined, isLoading: true };
    render(<JoinPage />);
    expect(screen.getByRole("status").textContent).toBe("Loading invite…");
  });

  describe("accessibility", () => {
    it.each([
      ["signed out", { userId: null }],
      ["signed in", { userId: "u9" }],
      ["registration closed", { userId: null, invite: { data: preview({ registrationOpen: false }), isLoading: false } }],
      ["a full team", { userId: "u9", invite: { data: preview({ spotsLeft: 0 }), isLoading: false } }],
      ["an invalid link", { userId: null, invite: { data: undefined, isLoading: false } }],
      ["loading", { userId: null, invite: { data: undefined, isLoading: true } }],
    ])("has no violations: %s", async (_label, state) => {
      Object.assign(h, state);
      const { container } = render(<JoinPage />);
      expect(screen.queryAllByRole("heading", { level: 1 }).length).toBeLessThanOrEqual(1);
      await expectAccessible(container);
    });

    it("has no violations while showing an error", async () => {
      h.userId = "u9";
      h.joinError = { message: "This team is already full" };
      const { container } = render(<JoinPage />);
      await expectAccessible(container);
    });
  });
});
