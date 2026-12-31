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
  uploadImage: vi.fn(),
  setImage: vi.fn(),
  prepareImage: vi.fn(),
  create: vi.fn(),
  createVenue: vi.fn(),
  updateVenue: vi.fn(),
  setCourts: vi.fn(),
  addCourts: vi.fn(),
  setStreams: vi.fn(),
  updateCourt: vi.fn(),
  deleteCourt: vi.fn(),
  createEvent: vi.fn(),
  templates: [] as object[],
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
        uploadImage: mutation((input) => h.uploadImage(input)),
        setImage: mutation((input) => h.setImage(input)),
        setCourts: mutation((input) => h.setCourts(input)),
        addCourts: mutation((input) => h.addCourts(input)),
        setStreams: mutation((input) => h.setStreams(input)),
      },
      court: { update: mutation((input) => h.updateCourt(input)), delete: mutation((input) => h.deleteCourt(input)) },
      template: { listMine: { useQuery: () => ({ data: h.templates }) } },
      event: { create: mutation((input) => h.createEvent(input)) },
      location: { listMine: { useQuery: () => ({ data: h.state.venues }) }, create: mutation((input) => h.createVenue(input)), update: mutation((input) => h.updateVenue(input)) },
    },
  };
});

vi.mock("../lib/tournamentImage", () => ({ prepareImage: h.prepareImage }));

import { ManageTournament } from "../components/manage/ManageTournament";
import { TournamentCourts } from "../components/manage/TournamentCourts";
import { TournamentStreams } from "../components/manage/TournamentStreams";
import { TournamentEvents } from "../components/manage/TournamentEvents";
import { TournamentHomeForm } from "../components/manage/TournamentHomeForm";
import { ownTimeZone } from "../lib/venueTime";
import { expectAccessible } from "./a11y";

const beach = { id: "v1", name: "Ocean Beach Courts", address: "120 Shoreline Dr", notes: "Parking is free before 9:00 AM.", courts: [{ id: "c1" }, { id: "c2" }] };
const gym = { id: "v2", name: "Eastside Rec Center", address: null, notes: null, courts: [] };
const chosen = ({ courts: _courts, ...v }: typeof beach | typeof gym) => v;
const court = (n: number) => ({ id: `c${n}`, name: `Court ${n}`, surface: "sand" });

beforeEach(() => {
  vi.clearAllMocks();
  h.pathname = "/tournament/t1/manage/home";
  h.state = {
    error: null,
    venues: [gym, beach],
    tournament: {
      id: "t1", name: "Summer Sand Classic", host: "Dana Whitfield", description: "Bring water.", status: "DRAFT",
      startDate: "2027-06-18", endDate: "2027-06-20", venue: chosen(beach), venueLocked: false, events: [],
      image: null, imagePath: null, storesImages: true,
      courts: [court(1), court(2)], spareCourts: [], streams: [],
    },
  };
  // Saving changes what the page reads, as the server would.
  const merge = (change: object) => { h.state.tournament = { ...h.state.tournament, ...change }; };
  h.update.mockImplementation(async ({ id: _id, ...change }: { id: string }) => merge(change));
  h.setLocation.mockImplementation(async ({ locationId }: { locationId: string | null }) => {
    const venue = h.state.venues.find((v) => v.id === locationId) as typeof beach | undefined;
    merge({ venue: venue ? chosen(venue) : null });
  });
  h.prepareImage.mockResolvedValue("anBlZw==");
  h.uploadImage.mockResolvedValue({ imagePath: "t1/new.jpg" });
  h.setImage.mockImplementation(async ({ imagePath }: { imagePath: string | null }) => merge({ imagePath, image: imagePath && `https://files.test/${imagePath}` }));
  h.setCourts.mockImplementation(async ({ courtIds, events }: { courtIds: string[]; events: { eventId: string; courtIds: string[] }[] }) => {
    const t = h.state.tournament as { courts: { id: string }[]; spareCourts: { id: string }[]; events: { id: string }[] };
    const all = [...t.courts, ...t.spareCourts].sort((a, b) => a.id.localeCompare(b.id));
    merge({
      courts: all.filter((c) => courtIds.includes(c.id)),
      spareCourts: all.filter((c) => !courtIds.includes(c.id)),
      events: t.events.map((e) => ({ ...e, courtIds: events.find((p) => p.eventId === e.id)?.courtIds ?? [] })),
    });
  });
  h.addCourts.mockResolvedValue([{ id: "c3" }, { id: "c4" }]);
  h.setStreams.mockImplementation(async ({ streams }: { streams: unknown[] }) => merge({ streams }));
  h.updateCourt.mockResolvedValue({});
  h.deleteCourt.mockResolvedValue({});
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

describe("the tournament's image", () => {
  const picture = new File(["x"], "beach.png", { type: "image/png" });
  const choose = () => userEvent.upload(screen.getByLabelText("Image file"), picture);
  const shown = (view: ReturnType<typeof home>) => [...view.container.querySelectorAll("img")].map((i) => i.getAttribute("src"));

  it("saves the one chosen, shows it here and in the sidebar, and can undo it", async () => {
    const view = home();
    expect(screen.queryByRole("button", { name: "Remove image" })).toBeNull();
    await choose();
    await screen.findByRole("button", { name: "Change image" });
    expect(h.uploadImage).toHaveBeenCalledWith({ id: "t1", jpeg: "anBlZw==" });
    expect(h.setImage).toHaveBeenCalledWith({ id: "t1", imagePath: "t1/new.jpg" });
    expect(shown(view)).toEqual(["https://files.test/t1/new.jpg", "https://files.test/t1/new.jpg"]);
    await expectAccessible(view.container);
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    await screen.findByRole("button", { name: "Add an image" });
    expect(h.setImage).toHaveBeenLastCalledWith({ id: "t1", imagePath: null });
  });

  it("can be removed", async () => {
    Object.assign(h.state.tournament!, { imagePath: "t1/old.jpg", image: "https://files.test/t1/old.jpg" });
    const view = home();
    await userEvent.click(screen.getByRole("button", { name: "Remove image" }));
    await waitFor(() => expect(shown(view)).toEqual([]));
  });

  it("says why when a picture can't be read, and sends nothing", async () => {
    h.prepareImage.mockRejectedValue(new Error("That picture couldn’t be read. Try a JPEG or PNG."));
    home();
    await choose();
    expect((await screen.findByRole("alert")).textContent).toContain("Try a JPEG or PNG.");
    expect(h.uploadImage).not.toHaveBeenCalled();
  });

  it("isn't offered where there is no storage", () => {
    h.state.tournament!.storesImages = false;
    home();
    expect(screen.queryByText("Image")).toBeNull();
  });
});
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
    expect(screen.getByRole("link", { name: "Go to Courts" }).parentElement!.textContent).toBe("2 courts · Go to Courts");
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
    expect(h.createVenue).toHaveBeenCalledWith({ name: "North Park", timeZone: ownTimeZone() });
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
    expect(h.updateVenue).toHaveBeenCalledWith({ id: "v1", name: "Ocean Beach Courts", address: null, notes: "Parking is free before 9:00 AM.", timeZone: ownTimeZone() });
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
    expect(h.push).toHaveBeenCalledWith("/event/e1/manage/format");
    await expectAccessible(container);
  });

  describe("New event", () => {
    const openDialog = async () => {
      events();
      await userEvent.click(screen.getByRole("button", { name: "New event" }));
      return within(screen.getByRole("dialog", { name: "New event" }));
    };
    beforeEach(() => {
      h.templates = [];
      h.createEvent.mockResolvedValue({ id: "e9" });
    });

    it("starts an event with a simple format", async () => {
      const dialog = await openDialog();
      expect(dialog.queryByRole("radio", { name: /Saved template/ })).toBeNull();
      await expectAccessible(document.body);
      await userEvent.clear(dialog.getByRole("textbox", { name: /^Most teams/ }));
      await userEvent.click(dialog.getByRole("button", { name: "Create event" }));
      expect(dialog.getByText("Enter a name.")).toBeTruthy();
      expect(dialog.getByText("Enter a whole number from 2 to 512.")).toBeTruthy();
      expect(h.createEvent).not.toHaveBeenCalled();

      await userEvent.type(dialog.getByRole("textbox", { name: /^Name/ }), "Women’s Open");
      await userEvent.type(dialog.getByRole("textbox", { name: /^Most teams/ }), "24");
      await userEvent.click(dialog.getByRole("radio", { name: /^Round robin/ }));
      await userEvent.selectOptions(dialog.getByRole("combobox", { name: /^Team size/ }), "2");
      await userEvent.selectOptions(dialog.getByRole("combobox", { name: /^Number of days/ }), "3");
      // Starting on the last day leaves room for one.
      await userEvent.selectOptions(dialog.getByRole("combobox", { name: /^First day/ }), "Sun, Jun 20");
      await userEvent.click(dialog.getByRole("button", { name: "Create event" }));
      expect(h.createEvent).toHaveBeenCalledWith({
        tournamentId: "t1", name: "Women’s Open", teamSize: 2, entryCap: 24, firstDay: 3, days: 1,
        stages: [expect.objectContaining({ name: "Pools", type: "POOL_PLAY", poolSize: 4 })],
      });
      await waitFor(() => expect(h.push).toHaveBeenCalledWith("/event/e9/manage/format"));
    });

    it("fills in from a template, with its days fitted to the tournament", async () => {
      const stage = { key: "a", name: "Pools", type: "POOL_PLAY", day: 5, poolSize: 4, matchFormat: null, next: [] };
      h.templates = [{ id: "x1", name: "Big weekend", teamSize: 6, entryCap: 128, days: 5, stages: [stage] }];
      const dialog = await openDialog();
      await userEvent.click(dialog.getByRole("radio", { name: /^Saved template/ }));
      expect(dialog.getByText("Sixes · 128 teams · Round robin · 5 days")).toBeTruthy();
      await userEvent.type(dialog.getByRole("textbox", { name: /^Name/ }), "Open Sixes");
      await userEvent.click(dialog.getByRole("button", { name: "Create event" }));
      expect(h.createEvent).toHaveBeenCalledWith({ tournamentId: "t1", name: "Open Sixes", teamSize: 6, entryCap: 128, firstDay: 1, days: 3, stages: [{ ...stage, day: 3 }] });
    });
  });

  it("explains events when there are none", () => {
    events();
    expect(screen.getByRole("heading", { name: "No events yet" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "New event" })).toBeTruthy();
  });
});

describe("Courts", () => {
  const event = (n: number, over: object = {}) => ({ id: `e${n}`, name: `Event ${n}`, teamSize: 4, entryCap: 16, status: "DRAFT", firstDay: 1, days: 1, teams: 0, winner: null, stages: [], courtIds: ["c1", "c2"], ...over });
  const courts = () => {
    h.pathname = "/tournament/t1/manage/courts";
    return render(<ManageTournament id="t1"><TournamentCourts /></ManageTournament>);
  };
  const box = (name: string) => screen.getByRole("checkbox", { name }) as HTMLInputElement;

  it("checks the courts each event uses, saving and undoing each change", async () => {
    h.state.tournament!.events = [event(1), event(2, { courtIds: ["c2"], firstDay: 2 })];
    const { container } = courts();
    expect(box("Event 1 on every court").checked).toBe(true);
    expect(box("Event 2 on every court").indeterminate).toBe(true);
    expect(screen.getByRole("columnheader", { name: /Event 2/ }).textContent).toBe("Event 2Sat, Jun 19 · 1 court");
    await expectAccessible(container);

    await userEvent.click(box("Event 2 on Court 1"));
    expect(h.setCourts).toHaveBeenCalledWith({ id: "t1", courtIds: ["c1", "c2"], events: [{ eventId: "e1", courtIds: ["c1", "c2"] }, { eventId: "e2", courtIds: ["c2", "c1"] }] });
    await said("Saved");
    await userEvent.click(box("Event 1 on every court"));
    await said("Saved");
    expect(screen.getByText("Event 1 has no courts yet.")).toBeTruthy();
    await userEvent.click(undo());
    await said("Undone");
    expect(box("Event 1 on Court 1").checked).toBe(true);
  });

  it("builds quick clicks on each other, and takes back one that fails", async () => {
    h.state.tournament!.events = [event(1, { courtIds: [] })];
    let finish = () => {};
    const save = h.setCourts.getMockImplementation()!;
    h.setCourts.mockImplementationOnce(async (input) => { await new Promise<void>((resolve) => { finish = resolve; }); return save(input); });
    courts();
    await userEvent.click(box("Event 1 on Court 1"));
    await userEvent.click(box("Event 1 on Court 2"));
    expect([box("Event 1 on Court 1").checked, box("Event 1 on Court 2").checked]).toEqual([true, true]);
    await act(async () => finish());
    await said("Saved");
    expect(h.setCourts.mock.calls.at(-1)![0].events[0].courtIds).toEqual(["c1", "c2"]);

    h.setCourts.mockRejectedValueOnce(new Error("Some courts being removed have matches assigned"));
    await userEvent.click(box("Event 1 on Court 1"));
    expect((await screen.findByRole("alert")).textContent).toContain("have matches assigned");
    await waitFor(() => expect(box("Event 1 on Court 1").checked).toBe(true));
  });

  it("only adds courts to a live event, and leaves a finished one alone", () => {
    h.state.tournament!.events = [
      event(1, { status: "IN_PROGRESS", courtIds: ["c1"], stages: [{ type: "SINGLE_ELIM", matches: 3, done: 1 }] }),
      event(2, { status: "IN_PROGRESS", courtIds: ["c1"], stages: [{ type: "SINGLE_ELIM", matches: 3, done: 3 }] }),
    ];
    courts();
    expect([box("Event 1 on Court 1").disabled, box("Event 1 on Court 2").disabled]).toEqual([true, false]);
    expect([box("Event 2 on Court 1").disabled, box("Event 2 on Court 2").disabled]).toEqual([true, true]);
    expect(screen.getByText(/^Once an event is live/)).toBeTruthy();
    // The finished event no longer needs the court, so nothing is shared.
    expect(screen.queryByText(/used by more than one event/)).toBeNull();
  });

  it("says which courts events share, and when", () => {
    h.state.tournament!.events = [event(1, { days: 2 }), event(2, { firstDay: 2, courtIds: ["c2"] })];
    courts();
    expect(screen.getByText("Court 2 is used by more than one event on Sat, Jun 19. That works if they play at different times.")).toBeTruthy();
  });

  it("adds numbered courts, and Undo takes them back out of the venue", async () => {
    h.state.tournament!.events = [event(1)];
    const { container } = courts();
    await userEvent.click(screen.getByRole("button", { name: "Add courts" }));
    const dialog = within(screen.getByRole("dialog", { name: "Add courts" }));
    await userEvent.clear(dialog.getByRole("textbox", { name: /^How many/ }));
    await userEvent.type(dialog.getByRole("textbox", { name: /^How many/ }), "2");
    expect(dialog.getByText("Adds Court 3 and Court 4.")).toBeTruthy();
    await expectAccessible(container);
    await userEvent.click(dialog.getByRole("button", { name: "Add courts" }));
    await waitFor(() => expect(h.addCourts).toHaveBeenCalledWith({ id: "t1", count: 2, name: "Court", surface: "sand", forEvents: true }));
    await said("Saved");
    await userEvent.click(undo());
    await said("Undone");
    expect(h.deleteCourt.mock.calls).toEqual([[{ id: "c3" }], [{ id: "c4" }]]);
  });

  it("renames a court, or removes it until it is added back", async () => {
    h.state.tournament!.events = [event(1)];
    courts();
    await userEvent.click(screen.getByRole("button", { name: "Edit Court 1" }));
    let dialog = within(screen.getByRole("dialog", { name: "Edit Court 1" }));
    const name = dialog.getByRole("textbox", { name: /^Name/ });
    await userEvent.clear(name);
    await userEvent.type(name, "court 2");
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    expect(dialog.getByText("There’s already a court 2.")).toBeTruthy();
    await userEvent.clear(name);
    await userEvent.type(name, "Center Court");
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(h.updateCourt).toHaveBeenCalledWith({ id: "c1", name: "Center Court", surface: "sand" }));

    await userEvent.click(screen.getByRole("button", { name: "Edit Court 1" }));
    dialog = within(screen.getByRole("dialog", { name: "Edit Court 1" }));
    await userEvent.click(dialog.getByRole("button", { name: "Remove from this tournament" }));
    await waitFor(() => expect(h.setCourts).toHaveBeenLastCalledWith({ id: "t1", courtIds: ["c2"], events: [{ eventId: "e1", courtIds: ["c2"] }] }));
    await userEvent.click(await screen.findByRole("button", { name: "Add back Court 1" }));
    await waitFor(() => expect(h.setCourts).toHaveBeenLastCalledWith({ id: "t1", courtIds: ["c2", "c1"], events: [{ eventId: "e1", courtIds: ["c2"] }] }));
  });

  it("asks for a venue first", async () => {
    Object.assign(h.state.tournament!, { venue: null, courts: [] });
    courts();
    await userEvent.click(within(screen.getByText(/^Courts are saved with a venue/)).getByRole("link"));
    expect(h.push).toHaveBeenCalledWith("/tournament/t1/manage/home");
    expect(screen.queryByRole("button", { name: "Add courts" })).toBeNull();
  });
});

describe("Live Streams", () => {
  const streams = () => {
    h.pathname = "/tournament/t1/manage/streams";
    return render(<ManageTournament id="t1"><TournamentStreams /></ManageTournament>);
  };
  const main = { name: "Main stream", url: "https://example.com/main", courtId: null };
  const input = (group: string, name: string) => within(screen.getByRole("group", { name: group })).getByRole("textbox", { name: new RegExp(`^${name}`) }) as HTMLInputElement;

  it("saves a stream once it has a name and a link", async () => {
    const { container } = streams();
    await userEvent.click(screen.getByRole("button", { name: "Add stream" }));
    await waitFor(() => expect(document.activeElement).toBe(input("Stream 1", "Name")));
    await userEvent.keyboard("Court 1 live");
    await userEvent.tab();
    expect(h.setStreams).not.toHaveBeenCalled();
    await userEvent.keyboard("nope");
    await userEvent.tab();
    expect(screen.getByText("Enter a web address, such as https://youtube.com/live.")).toBeTruthy();
    await userEvent.clear(input("Court 1 live", "Link"));
    await userEvent.type(input("Court 1 live", "Link"), "twitch.tv/volley");
    await userEvent.tab();
    expect(h.setStreams).toHaveBeenCalledWith({ id: "t1", streams: [{ name: "Court 1 live", url: "https://twitch.tv/volley", courtId: null }] });
    await said("Saved");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: /^Court/ }), "c1");
    await waitFor(() => expect(h.setStreams).toHaveBeenLastCalledWith({ id: "t1", streams: [{ name: "Court 1 live", url: "https://twitch.tv/volley", courtId: "c1" }] }));
    await expectAccessible(container);
  });

  it("lets a court have only one stream", () => {
    h.state.tournament!.streams = [{ ...main, courtId: "c1" }, { ...main, name: "Second" }];
    streams();
    const second = within(screen.getByRole("group", { name: "Second" }));
    expect((second.getByRole("option", { name: "Court 1 (has a stream)" }) as HTMLOptionElement).disabled).toBe(true);
    expect((second.getByRole("option", { name: "Court 2" }) as HTMLOptionElement).disabled).toBe(false);
  });

  it("removes one, and Undo brings it back", async () => {
    h.state.tournament!.streams = [main, { ...main, name: "Second" }];
    streams();
    await userEvent.click(screen.getByRole("button", { name: "Remove Main stream" }));
    expect(h.setStreams).toHaveBeenCalledWith({ id: "t1", streams: [{ ...main, name: "Second" }] });
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Remove Second" })));
    await said("Saved");
    await userEvent.click(undo());
    await said("Undone");
    expect(screen.getAllByRole("group").map((g) => g.getAttribute("aria-label"))).toEqual(["Main stream", "Second"]);
  });

  it("keeps a saved stream until a mistake in it is fixed", async () => {
    h.state.tournament!.streams = [main];
    streams();
    await userEvent.clear(input("Main stream", "Link"));
    await userEvent.tab();
    expect(screen.getByText("Enter a web address, such as https://youtube.com/live.")).toBeTruthy();
    expect(h.setStreams).not.toHaveBeenCalled();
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
