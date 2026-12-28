// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ListedTournament } from "../lib/homePage";

const h = vi.hoisted(() => ({
  push: vi.fn(),
  getSession: vi.fn(),
  state: {} as { data: unknown; isLoading: boolean },
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: h.push }) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("../lib/auth", () => ({ auth: { api: { getSession: h.getSession } } }));
vi.mock("../lib/auth-client", () => ({ authClient: {} }));
vi.mock("../lib/trpc", () => ({ trpc: { tournament: { listPublic: { useQuery: () => h.state }, create: { useMutation: () => ({}) } } } }));

import HomePage, { metadata } from "../app/page";
import { Home } from "../components/Home";
import { expectAccessible } from "./a11y";

const listed = (n: number, more: Partial<ListedTournament> = {}): ListedTournament => ({
  id: `t${n}`, name: `Tournament ${n}`, image: null, state: "open", past: false, startDate: "2027-06-19", endDate: "2027-06-20", venue: "Ocean Beach Courts",
  events: [{ name: "Men’s Open", state: "open", entryCap: 16, teams: 7 }, { name: "Coed Quads", state: "closed", entryCap: 8, teams: 8 }], playing: 0, ...more,
});
const past = (n: number) => listed(n, { state: "completed", past: true, startDate: `2027-05-0${n}`, endDate: null });

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia ??= vi.fn(() => ({ matches: true })) as never;
  h.state = { data: [listed(1), listed(2, { state: "live", playing: 4, image: "https://files.test/a.jpg", venue: "Harbor Courts" }), ...[3, 4, 5, 6, 7].map(past)], isLoading: false };
});
afterEach(cleanup);

const section = (name: string) => within(screen.getByRole("region", { name }));

describe("home page", () => {
  it("has its own title and description", () => {
    expect(String(metadata.title)).toContain("VolleyXP");
    expect(metadata.description).toBeTruthy();
  });

  it("says what VolleyXP is to someone who isn't signed in, and lets them start or look", async () => {
    h.getSession.mockResolvedValue(null);
    render(await HomePage());
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Volleyball tournaments made easy");
    // The bracket is only a picture, and finding is a list to read, not a search.
    expect(screen.getAllByText("High Tide")[0]!.closest("[aria-hidden=true]")).toBeTruthy();
    expect(screen.queryByRole("searchbox")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Find a tournament" }));
    expect(document.activeElement).toBe(screen.getByRole("group", { name: "Tournaments" }));
    await userEvent.click(screen.getByRole("button", { name: "Create a tournament" }));
    expect(screen.getByRole("dialog", { name: "New tournament" })).toBeTruthy();
    expect(h.push).not.toHaveBeenCalled();
  });

  it("goes straight to the tournaments for someone who is", async () => {
    h.getSession.mockResolvedValue({ user: { id: "u" } });
    render(await HomePage());
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Tournaments");
    expect(screen.queryByRole("button", { name: "Create a tournament" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Your tournaments" }));
    expect(h.push).toHaveBeenCalledWith("/dashboard");
  });

  it("shows what is on, next and over, each as a card that opens it", async () => {
    const { container } = render(<Home signedIn />);
    expect(screen.getAllByRole("heading", { level: 2 }).map((x) => x.textContent)).toEqual(["Live now", "Coming up", "Past tournaments"]);
    const live = section("Live now").getByRole("link");
    expect(live.getAttribute("href")).toBe("/tournament/t2");
    expect(live.textContent).toContain("Live");
    expect(live.textContent).toContain("4 matches being played");
    expect(live.querySelector("img")?.getAttribute("src")).toBe("https://files.test/a.jpg");
    const next = section("Coming up").getByRole("link");
    for (const text of ["Registration open", "Jun 19 to 20, 2027 · Ocean Beach Courts", "Men’s Open, Coed Quads", "9 spots left"]) expect(within(next).getByText(text)).toBeTruthy();
    expect(container.querySelectorAll("img")).toHaveLength(1);
    await userEvent.click(next);
    expect(h.push).toHaveBeenCalledWith("/tournament/t1");
    expect(section("Past tournaments").queryByText("Completed")).toBeNull();
  });

  it("shows three past tournaments until asked for the rest", async () => {
    render(<Home signedIn />);
    expect(section("Past tournaments").getAllByRole("link")).toHaveLength(3);
    await userEvent.click(screen.getByRole("button", { name: "Show all 5 past tournaments" }));
    expect(section("Past tournaments").getAllByRole("link")).toHaveLength(5);
    await userEvent.click(screen.getByRole("button", { name: "Show fewer past tournaments" }));
    expect(section("Past tournaments").getAllByRole("link")).toHaveLength(3);
  });

  it("searches by name or venue, and says how many it found", async () => {
    render(<Home signedIn />);
    const search = screen.getByRole("searchbox", { name: "Search tournaments" });
    await userEvent.type(search, "harbor");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("status").textContent).toBe("1 tournament");
    // Everything that is left shows, with nothing held back.
    await userEvent.clear(search);
    await userEvent.type(search, "ocean");
    expect(section("Past tournaments").getAllByRole("link")).toHaveLength(5);
    await userEvent.type(search, "zzz");
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "Show all tournaments" }));
    expect(screen.getAllByRole("link")).toHaveLength(5);
  });

  it("says when it is loading, when it failed, and when there are none", () => {
    h.state = { data: undefined, isLoading: true };
    const view = render(<Home signedIn />);
    expect(screen.getByRole("status").textContent).toBe("Loading tournaments…");
    h.state = { data: undefined, isLoading: false };
    view.rerender(<Home signedIn />);
    expect(screen.getByRole("alert").textContent).toContain("couldn’t be loaded");
    h.state = { data: [], isLoading: false };
    view.rerender(<Home signedIn />);
    expect(screen.getByText("No tournaments yet")).toBeTruthy();
    expect(screen.queryByRole("searchbox")).toBeNull();
  });
});

describe("home page accessibility", () => {
  it.each([
    ["with tournaments", {}],
    ["with none", { data: [] }],
    ["while loading", { data: undefined, isLoading: true }],
    ["after an error", { data: undefined }],
  ])("has no violations %s", async (_label, overrides) => {
    h.state = { ...h.state, ...overrides };
    for (const signedIn of [true, false]) {
      const { container, unmount } = render(<Home signedIn={signedIn} />);
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      await expectAccessible(container);
      unmount();
    }
  });
});
