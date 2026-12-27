// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({
  push: vi.fn(),
  pathname: "/tournament/t1/manage/home",
  state: {} as { tournament: Record<string, unknown> | undefined; error: { data: { code: string } } | null; venues: Record<string, unknown>[] },
  update: vi.fn(),
  setLocation: vi.fn(),
  create: vi.fn(),
  createVenue: vi.fn(),
  updateVenue: vi.fn(),
  redraw: () => {},
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: h.push }), usePathname: () => h.pathname }));
vi.mock("../lib/trpc", async () => {
  const { useReducer, useState } = await import("react");
  // Like the real one: a mutation is pending until it settles, and keeps its error.
  const mutation = (send: (input: unknown) => Promise<unknown>) => ({
    useMutation: () => {
      const [status, setStatus] = useState<{ isPending: boolean; error: Error | null }>({ isPending: false, error: null });
      return {
        ...status,
        reset: () => setStatus({ isPending: false, error: null }),
        mutateAsync: async (input: unknown) => {
          setStatus({ isPending: true, error: null });
          try {
            const result = await send(input);
            setStatus({ isPending: false, error: null });
            return result;
          } catch (error) {
            setStatus({ isPending: false, error: error as Error });
            throw error;
          }
        },
      };
    },
  });
  const invalidate = async () => h.redraw();
  return {
    trpc: {
      useUtils: () => ({ tournament: { getManaged: { invalidate }, getById: { invalidate } }, location: { listMine: { invalidate } } }),
      tournament: {
        getManaged: {
          useQuery: () => {
            const [, redraw] = useReducer((n: number) => n + 1, 0);
            h.redraw = redraw;
            return { data: h.state.tournament, error: h.state.error, isLoading: !h.state.tournament && !h.state.error };
          },
        },
        update: mutation((input) => h.update(input)),
        setLocation: mutation((input) => h.setLocation(input)),
        create: mutation((input) => h.create(input)),
      },
      location: { listMine: { useQuery: () => ({ data: h.state.venues }) }, create: mutation((input) => h.createVenue(input)), update: mutation((input) => h.updateVenue(input)) },
    },
  };
});

import { ManageTournament } from "../components/manage/ManageTournament";
import { TournamentEvents } from "../components/manage/TournamentEvents";
import { TournamentHomeForm } from "../components/manage/TournamentHomeForm";
import { expectAccessible } from "./a11y";

const beach = { id: "v1", name: "Ocean Beach Courts", address: "120 Shoreline Dr", notes: "Parking is free before 9:00 AM.", courts: [{ id: "c1" }, { id: "c2" }] };
const gym = { id: "v2", name: "Eastside Rec Center", address: null, notes: null, courts: [] };
const chosen = (v: typeof beach | typeof gym) => ({ ...v, courts: v.courts.length });

beforeEach(() => {
  vi.clearAllMocks();
  h.pathname = "/tournament/t1/manage/home";
  h.state = {
    error: null,
    venues: [gym, beach],
    tournament: {
      id: "t1", name: "Summer Sand Classic", host: "Dana Whitfield", description: "Bring water.", status: "DRAFT",
      startDate: "2027-06-18", endDate: "2027-06-20", venue: chosen(beach), venueLocked: false, events: [],
    },
  };
  // Saving changes what the page reads, as the server would.
  const merge = (change: object) => { h.state.tournament = { ...h.state.tournament, ...change }; };
  h.update.mockImplementation(async ({ id: _id, ...change }: { id: string }) => merge(change));
  h.setLocation.mockImplementation(async ({ locationId }: { locationId: string | null }) => {
    const venue = h.state.venues.find((v) => v.id === locationId) as typeof beach | undefined;
    merge({ venue: venue ? chosen(venue) : null });
  });
  h.create.mockResolvedValue({ id: "t2" });
  h.createVenue.mockImplementation(async (input: { name: string }) => {
    const venue = { id: "v3", address: null, notes: null, courts: [], ...input };
    h.state.venues = [...h.state.venues, venue];
    return venue;
  });
  h.updateVenue.mockImplementation(async (input: { id: string; name: string }) => input);
});
afterEach(cleanup);

const home = () => render(<ManageTournament id="t1"><TournamentHomeForm /></ManageTournament>);
const field = (name: string) => screen.getByRole("textbox", { name: new RegExp(`^${name}`) }) as HTMLInputElement;
const undo = () => screen.getByRole("button", { name: "Undo" }) as HTMLButtonElement;
const said = (text: string) => waitFor(() => expect(screen.getAllByRole("status").some((s) => s.textContent === text)).toBe(true));

describe("Tournament Home", () => {
  it("shows the tournament in the frame", async () => {
    const { container } = home();
    expect(screen.getAllByText("Jun 18 to 20, 2027 · Ocean Beach Courts")).toHaveLength(1);
    expect(field("Tournament name").value).toBe("Summer Sand Classic");
    expect(field("About").value).toBe("Bring water.");
    expect(screen.getByText("120 Shoreline Dr")).toBeTruthy();
    expect(screen.getByText("2 courts")).toBeTruthy();
    expect(undo().disabled).toBe(true);
    expect(document.title).toBe("Tournament Home · Summer Sand Classic · VolleyXP");
    await expectAccessible(container);
  });

  it("saves a field on leaving it, and Undo puts it back", async () => {
    home();
    await userEvent.clear(field("Tournament name"));
    await userEvent.type(field("Tournament name"), "Fall Classic");
    expect(h.update).not.toHaveBeenCalled();
    await userEvent.tab();
    expect(h.update).toHaveBeenCalledWith({ id: "t1", name: "Fall Classic" });
    await said("Saved");
    await userEvent.click(undo());
    await said("Undone");
    expect(h.update).toHaveBeenLastCalledWith({ id: "t1", name: "Summer Sand Classic" });
    expect(field("Tournament name").value).toBe("Summer Sand Classic");
    expect(undo().disabled).toBe(true);
  });

  it("doesn't save an empty name, or one that didn't change", async () => {
    home();
    await userEvent.click(field("Tournament name"));
    await userEvent.tab();
    await userEvent.clear(field("Tournament name"));
    await userEvent.tab();
    expect(screen.getByText("Enter a name.")).toBeTruthy();
    expect(h.update).not.toHaveBeenCalled();
  });

  it("says when something wasn't saved, and keeps what was typed", async () => {
    h.update.mockRejectedValueOnce(new Error("The server is resting."));
    home();
    await userEvent.type(field("About"), " And shade.");
    await userEvent.tab();
    expect((await screen.findByRole("alert")).textContent).toBe("That wasn't saved. The server is resting.");
    expect(field("About").value).toBe("Bring water. And shade.");
    expect(undo().disabled).toBe(true);
  });

  it("moves the last day with the first, and never saves half a date", async () => {
    home();
    await userEvent.clear(field("First day"));
    await userEvent.type(field("First day"), "7/2/2027");
    expect(h.update).toHaveBeenCalledTimes(1);
    expect(h.update).toHaveBeenCalledWith({ id: "t1", startDate: "2027-07-02", endDate: "2027-07-04" });
    await said("Saved");
    await userEvent.clear(field("Last day"));
    await userEvent.type(field("Last day"), "7/1/2027");
    await userEvent.tab();
    expect(h.update).toHaveBeenCalledTimes(1);
  });

  it("changes the venue, and adds one that is then chosen", async () => {
    const { container } = home();
    const picker = screen.getByRole("combobox", { name: /^Venue/ });
    await userEvent.selectOptions(picker, "v2");
    expect(h.setLocation).toHaveBeenCalledWith({ id: "t1", locationId: "v2" });
    await screen.findByText("No address yet");

    await userEvent.click(screen.getByRole("button", { name: "New venue" }));
    const dialog = within(screen.getByRole("dialog", { name: "New venue" }));
    await userEvent.type(dialog.getByRole("textbox", { name: /^Name/ }), "ocean beach courts");
    await userEvent.click(dialog.getByRole("button", { name: "Add venue" }));
    expect(dialog.getByText("You already have Ocean Beach Courts. Choose it from the list.")).toBeTruthy();
    await userEvent.clear(dialog.getByRole("textbox", { name: /^Name/ }));
    await userEvent.type(dialog.getByRole("textbox", { name: /^Name/ }), "North Park");
    await expectAccessible(container);
    await userEvent.click(dialog.getByRole("button", { name: "Add venue" }));
    await waitFor(() => expect(h.setLocation).toHaveBeenLastCalledWith({ id: "t1", locationId: "v3" }));
    expect(h.createVenue).toHaveBeenCalledWith({ name: "North Park" });
    await said("Saved");
    await userEvent.click(undo());
    await waitFor(() => expect(h.setLocation).toHaveBeenLastCalledWith({ id: "t1", locationId: "v2" }));
  });

  it("edits the venue it has", async () => {
    home();
    await userEvent.click(screen.getByRole("button", { name: "Edit venue" }));
    const dialog = within(screen.getByRole("dialog", { name: "Edit venue" }));
    await userEvent.clear(dialog.getByRole("textbox", { name: /^Address/ }));
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    expect(h.updateVenue).toHaveBeenCalledWith({ id: "v1", name: "Ocean Beach Courts", address: null, notes: "Parking is free before 9:00 AM." });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Edit venue" })).toBeNull());
  });

  it("locks the venue once matches hold it", () => {
    h.state.tournament!.venueLocked = true;
    home();
    expect((screen.getByRole("combobox", { name: /^Venue/ }) as HTMLSelectElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "New venue" })).toBeNull();
    expect(screen.getByRole("button", { name: "Edit venue" })).toBeTruthy();
  });

  it("undoes edits in turn, latest first, even while one is still saving", async () => {
    const waiting: (() => void)[] = [];
    h.update.mockImplementation(({ id: _id, ...change }: { id: string }) => new Promise<void>((resolve) => waiting.push(() => {
      h.state.tournament = { ...h.state.tournament, ...change };
      resolve();
    })));
    home();
    await userEvent.type(field("Tournament name"), "!");
    await userEvent.type(field("About"), "!");
    await userEvent.tab();
    // The second waits for the first.
    expect(h.update.mock.calls.map(([a]) => a)).toEqual([{ id: "t1", name: "Summer Sand Classic!" }]);
    await act(async () => waiting.shift()!());
    await waitFor(() => expect(h.update).toHaveBeenCalledTimes(2));
    await act(async () => waiting.shift()!());
    await said("Saved");
    await userEvent.click(undo());
    await waitFor(() => expect(h.update).toHaveBeenLastCalledWith({ id: "t1", description: "Bring water." }));
  });
});

describe("New tournament", () => {
  it("starts one and goes to its events", async () => {
    const { container } = home();
    await userEvent.click(screen.getByRole("button", { name: "New tournament" }));
    const dialog = within(screen.getByRole("dialog", { name: "New tournament" }));
    await userEvent.click(dialog.getByRole("button", { name: "Create tournament" }));
    expect(dialog.getByText("Enter a name.")).toBeTruthy();
    expect(h.create).not.toHaveBeenCalled();
    await userEvent.type(dialog.getByRole("textbox", { name: /^Name/ }), "Fall Classic");
    await userEvent.type(dialog.getByRole("textbox", { name: /^First day/ }), "10/1/2027");
    await userEvent.selectOptions(dialog.getByRole("combobox", { name: /^Venue/ }), "v1");
    expect(dialog.getByText("120 Shoreline Dr · 2 courts")).toBeTruthy();
    await expectAccessible(container);
    await userEvent.click(dialog.getByRole("button", { name: "Create tournament" }));
    expect(h.create).toHaveBeenCalledWith({ name: "Fall Classic", startDate: "2027-10-01", endDate: "2027-10-01", locationId: "v1" });
    await waitFor(() => expect(h.push).toHaveBeenCalledWith("/tournament/t2/manage/events"));
  });
});

describe("Events", () => {
  const events = () => {
    h.pathname = "/tournament/t1/manage/events";
    return render(<ManageTournament id="t1"><TournamentEvents /></ManageTournament>);
  };

  it("lists each with its format, day and progress", async () => {
    h.state.tournament!.events = [
      { id: "e1", name: "Coed Quads", teamSize: 4, entryCap: 24, status: "IN_PROGRESS", firstDay: 2, teams: 24, winner: null, stages: [{ type: "POOL_PLAY", matches: 36, done: 36 }, { type: "DOUBLE_ELIM", matches: 14, done: 3 }] },
      { id: "e2", name: "Quads Social", teamSize: 4, entryCap: 12, status: "DRAFT", firstDay: 1, teams: 0, winner: null, stages: [] },
    ];
    const { container } = events();
    const [quads, social] = within(screen.getByRole("heading", { name: "Events" }).closest("div")!.parentElement!).getAllByRole("listitem");
    expect(quads!.textContent).toBe("Coed QuadsLiveQuads · 1 pool stage, then 1 bracket · Sat, Jun 1924 teams · 39 of 50 matches played");
    expect(social!.textContent).toBe("Quads SocialDraftQuads · No format yet · Fri, Jun 1812 teams at most");
    await userEvent.click(within(quads!).getByRole("link", { name: "Coed Quads" }));
    expect(h.push).toHaveBeenCalledWith("/event/e1");
    await expectAccessible(container);
  });

  it("explains events when there are none", () => {
    events();
    expect(screen.getByRole("heading", { name: "No events yet" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "New event" })).toBeTruthy();
  });
});

describe("a tournament that can't be managed", () => {
  it.each([
    ["UNAUTHORIZED", "Sign in to manage this tournament", "Sign in", "/sign-in"],
    ["NOT_FOUND", "Tournament not found", "Go to your tournaments", "/dashboard"],
    ["INTERNAL_SERVER_ERROR", "This tournament couldn't be loaded", "Go to your tournaments", "/dashboard"],
  ])("says so for %s", async (code, title, link, href) => {
    h.state = { ...h.state, tournament: undefined, error: { data: { code } } };
    home();
    expect(screen.getByRole("heading", { level: 1, name: title })).toBeTruthy();
    await userEvent.click(screen.getByRole("link", { name: link }));
    expect(h.push).toHaveBeenCalledWith(href);
  });
});
