// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

type Team = { id: string; name: string; status: string; createdAt: string; members: { user: { id: string; name: string } }[] };
const h = vi.hoisted(() => ({
  push: vi.fn(),
  pathname: "/event/e1/manage/registration",
  state: {} as { event: Record<string, unknown> | undefined; error: { data: { code: string } } | null; teams: unknown[]; format: EditedFormat },
  update: vi.fn(),
  setRegistration: vi.fn(),
  remove: vi.fn(),
  moveSeed: vi.fn(),
  addTeam: vi.fn(),
  deleteTeam: vi.fn(),
  saveFormat: vi.fn(),
  redraw: [] as (() => void)[],
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: h.push }), usePathname: () => h.pathname }));
vi.mock("../lib/trpc", async () => {
  const { useEffect, useReducer } = await import("react");
  const mutation = (send: (input: unknown) => Promise<unknown>) => ({ useMutation: () => ({ mutateAsync: send, isPending: false, error: null }) });
  const invalidate = async () => h.redraw.forEach((f) => f());
  const readFormat = () => ({ ...h.state.format, entryCap: 16, days: 1, rules: { bestOf: 3, pointsToWin: 25, pointsToWinLastGame: 15 } });
  const query = (read: () => object) => ({
    useQuery: () => {
      const [, redraw] = useReducer((n: number) => n + 1, 0);
      useEffect(() => {
        h.redraw.push(redraw);
        return () => { h.redraw = h.redraw.filter((f) => f !== redraw); };
      }, []);
      return read();
    },
  });
  return {
    trpc: {
      useUtils: () => ({ event: { getManaged: { invalidate }, getById: { invalidate }, getFormat: { invalidate, fetch: async () => readFormat() }, getProgress: { invalidate } }, team: { getByEvent: { invalidate } }, tournament: { getManaged: { invalidate } } }),
      event: {
        getManaged: query(() => ({ data: h.state.event, error: h.state.error, isLoading: !h.state.event && !h.state.error })),
        getFormat: query(() => ({ data: readFormat() })),
        getProgress: query(() => ({ data: undefined })),
        saveFormat: mutation((input) => h.saveFormat(input)),
        update: mutation((input) => h.update(input)),
        setRegistration: mutation((input) => h.setRegistration(input)),
      },
      team: { getByEvent: query(() => ({ data: h.state.teams })), remove: mutation((input) => h.remove(input)), moveSeed: mutation((input) => h.moveSeed(input)), create: mutation((input) => h.addTeam(input)), delete: mutation((input) => h.deleteTeam(input)) },
    },
  };
});

import type { EditedFormat } from "../lib/formatEdit";
import { EventFormat } from "../components/manage/EventFormat";
import { EventDetails } from "../components/manage/EventDetails";
import { EventPrizes } from "../components/manage/EventPrizes";
import { EventRegistration, removalEffect } from "../components/manage/EventRegistration";
import { ManageEvent } from "../components/manage/ManageEvent";
import { expectAccessible } from "./a11y";

const team = (n: number, status = "REGISTERED", players = 2): Team => ({
  id: `t${n}`, name: `Team ${n}`, status, createdAt: `2027-05-${String(n + 2).padStart(2, "0")}T18:00:00.000Z`,
  members: Array.from({ length: players }, (_, i) => ({ user: { id: `u${n}-${i}`, name: `Player ${n}${"ab"[i]}` } })),
});
const merge = (change: object) => { h.state.event = { ...h.state.event, ...change }; };

beforeEach(() => {
  vi.clearAllMocks();
  h.redraw = [];
  h.state = {
    error: null,
    format: { stages: [], courts: [] },
    teams: [team(1), team(2), team(3, "REGISTERED", 1), team(4, "WAITLISTED", 0)],
    event: {
      id: "e1", name: "Women’s Open", description: "Open to all.", status: "REGISTRATION", teamSize: 2, entryCap: 3, firstDay: 1, days: 1, payouts: [], locked: false, stages: [], courts: [{ id: "c1", name: "Court 1" }, { id: "c2", name: "Court 2" }],
      tournament: { id: "t1", name: "Summer Sand Classic", host: "Dana Whitfield", startDate: "2027-06-18", endDate: "2027-06-20" },
    },
  };
  h.update.mockImplementation(async ({ id: _id, ...change }: { id: string }) => merge(change));
  h.saveFormat.mockImplementation(async ({ stages, courts }: EditedFormat) => { h.state.format = { stages, courts }; });
  h.setRegistration.mockImplementation(async ({ open }: { open: boolean }) => merge({ status: open ? "REGISTRATION" : "SEEDING" }));
  h.remove.mockImplementation(async ({ teamIds }: { teamIds: string[] }) => { h.state.teams = (h.state.teams as Team[]).filter((t) => !teamIds.includes(t.id)); });
  h.moveSeed.mockImplementation(async ({ id, seed }: { id: string; seed: number }) => {
    const all = h.state.teams as Team[];
    const rest = all.filter((t) => t.id !== id);
    h.state.teams = [...rest.slice(0, seed - 1), all.find((t) => t.id === id)!, ...rest.slice(seed - 1)];
  });
});
afterEach(cleanup);

const show = (section: "format" | "registration" | "prizes" | "details") => {
  h.pathname = `/event/e1/manage/${section}`;
  const Page = { format: EventFormat, registration: EventRegistration, prizes: EventPrizes, details: EventDetails }[section];
  return render(<ManageEvent id="e1"><Page /></ManageEvent>);
};
const undo = () => screen.getByRole("button", { name: "Undo" }) as HTMLButtonElement;
const said = (text: string) => waitFor(() => expect(screen.getAllByRole("status").some((s) => s.textContent === text)).toBe(true));
const seeds = () => within(screen.getAllByRole("table")[0]!).getAllByRole("rowheader").map((r) => r.textContent);
const field = (name: string) => screen.getByRole("textbox", { name: new RegExp(`^${name}`) }) as HTMLInputElement;

describe("the event's frame", () => {
  it("belongs to its tournament, and opens and closes registration", async () => {
    const { container } = show("registration");
    await userEvent.click(screen.getByRole("link", { name: "All events" }));
    expect(h.push).toHaveBeenCalledWith("/tournament/t1/manage/events");
    expect(document.title).toBe("Registration · Women’s Open · VolleyXP");
    await expectAccessible(container);
    await userEvent.click(screen.getAllByRole("button", { name: "Close registration" })[0]!);
    expect(h.setRegistration).toHaveBeenCalledWith({ id: "e1", open: false });
    await said("Saved");
    expect(screen.getAllByRole("button", { name: "Open registration" }).length).toBeGreaterThan(0);
    // Opening and closing has its own button, so Undo leaves it alone.
    expect(undo().disabled).toBe(true);
  });

  it("has no registration button once matches are made", () => {
    merge({ locked: true, status: "IN_PROGRESS", stages: [{ type: "SINGLE_ELIM", matches: 3, done: 0 }] });
    show("registration");
    expect(screen.queryByRole("button", { name: /(Open|Close) registration/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit seeds" })).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(field("Most teams").disabled).toBe(true);
  });

  it("says when the event isn't yours", () => {
    h.state = { ...h.state, event: undefined, error: { data: { code: "NOT_FOUND" } } };
    show("details");
    expect(screen.getByRole("heading", { level: 1, name: "Event not found" })).toBeTruthy();
  });
});

describe("Format", () => {
  const press = (name: string | RegExp) => userEvent.click(screen.getAllByRole("button", { name })[0]!);
  const names = () => h.state.format.stages.map((s) => s.name);

  it("builds a format from nothing, saving each change, and Undo takes them back", async () => {
    show("format");
    await press("Round robin");
    await said("Pools added.");
    expect(names()).toEqual(["Pools"]);
    await press("Add the next stage");
    await userEvent.click(screen.getAllByRole("menuitem", { name: "Add double elimination", hidden: true }).at(-1)!);
    await said("Bracket added. 1st and 2nd from Pools go there.");
    expect(h.state.format.stages[0]!.next.map((l) => l.place)).toEqual([1, 2]);
    await userEvent.click(undo());
    await said("Undone");
    expect(names()).toEqual(["Pools"]);
    await userEvent.click(undo());
    await waitFor(() => expect(names()).toEqual([]));
    expect(screen.getByRole("heading", { name: "Choose the first stage" })).toBeTruthy();
  });

  it("keeps quick changes while the ones before them are still being saved", async () => {
    const waiting: (() => void)[] = [];
    h.saveFormat.mockImplementation(({ stages, courts }: EditedFormat) => new Promise<void>((done) => waiting.push(() => { h.state.format = { stages, courts }; done(); })));
    show("format");
    await press("Round robin");
    await press("Add the next stage");
    await userEvent.click(screen.getAllByRole("menuitem", { name: "Add single elimination", hidden: true }).at(-1)!);
    expect(screen.getByRole("article", { name: "Bracket" })).toBeTruthy();
    await act(async () => waiting[0]!());
    // The server has only the first, and the second is still shown.
    expect(names()).toEqual(["Pools"]);
    expect(screen.getByRole("article", { name: "Bracket" })).toBeTruthy();
    await act(async () => waiting[1]!());
    await waitFor(() => expect(names()).toEqual(["Pools", "Bracket"]));
  });

  it("goes back to what is saved when a change fails", async () => {
    show("format");
    h.saveFormat.mockRejectedValueOnce(new Error("Pools already has its matches, so the event's format can't change"));
    await press("Round robin");
    expect((await screen.findByRole("alert")).textContent).toContain("already has its matches");
    expect(screen.getByRole("heading", { name: "Choose the first stage" })).toBeTruthy();
  });

  it("opens registration only once the format could be played", async () => {
    merge({ status: "DRAFT" });
    show("format");
    await press("Open registration");
    await said("Choose the first stage before you open registration.");
    await press("Round robin");
    await said("Pools added.");
    await press("Add stage");
    await userEvent.click(screen.getAllByRole("menuitem", { name: "Add single elimination", hidden: true })[0]!);
    await said("Bracket added. Choose which teams go there.");
    await press("Open registration");
    await said("Fix Bracket before you open registration: no teams come here yet.");
    expect(h.setRegistration).not.toHaveBeenCalled();
    await userEvent.click(undo());
    await said("Undone");
    await press("Open registration");
    await waitFor(() => expect(h.setRegistration).toHaveBeenCalledWith({ id: "e1", open: true }));
  });
});

describe("Registration", () => {
  it("lists teams by seed and who is waiting", () => {
    show("registration");
    expect(screen.getByText("The event is full, so new teams join the waitlist.")).toBeTruthy();
    expect(screen.getByText("3 of 3 signed up.")).toBeTruthy();
    expect(seeds()).toEqual(["Team 1", "Team 2", "Team 3"]);
    expect(screen.getByText("Player 3a (1 of 2)")).toBeTruthy();
    const [, waitlist] = screen.getAllByRole("table");
    expect(within(waitlist!).getAllByRole("row")[1]!.textContent).toContain("1stTeam 4No players listed");
  });

  it("adds a team by hand, and Undo takes it out again", async () => {
    merge({ entryCap: 8 });
    h.addTeam.mockImplementation(async ({ name }: { name: string }) => { const t = { ...team(9, "REGISTERED", 0), name }; h.state.teams = [...h.state.teams, t]; return t; });
    h.deleteTeam.mockImplementation(async ({ id }: { id: string }) => { h.state.teams = (h.state.teams as Team[]).filter((t) => t.id !== id); });
    show("registration");
    await userEvent.click(screen.getByRole("button", { name: "Add team" }));
    const dialog = within(screen.getByRole("dialog", { name: "Add team" }));
    await userEvent.click(dialog.getByRole("button", { name: "Add team" }));
    expect(dialog.getByText("Enter a name.")).toBeTruthy();
    await userEvent.type(dialog.getByRole("textbox", { name: /^Team name/ }), "Walk/Ups{Enter}");
    expect(h.addTeam).toHaveBeenCalledWith({ eventId: "e1", name: "Walk/Ups" });
    await said("Saved");
    expect(seeds().at(-1)).toBe("Walk/Ups");
    await userEvent.click(undo());
    await waitFor(() => expect(h.deleteTeam).toHaveBeenCalledWith({ id: "t9" }));
  });

  it("says a team added to a full event will wait", async () => {
    show("registration");
    await userEvent.click(screen.getByRole("button", { name: "Add team" }));
    expect(screen.getByText("The event is full, so it joins the waitlist.")).toBeTruthy();
  });

  it("finds a team by its name or its players", async () => {
    show("registration");
    await userEvent.type(screen.getByRole("searchbox", { name: "Find a team" }), "player 2");
    expect(seeds()).toEqual(["Team 2"]);
  });

  it("moves a team to a typed seed, and Undo moves it back", async () => {
    const { container } = show("registration");
    await userEvent.click(screen.getByRole("button", { name: "Edit seeds" }));
    await expectAccessible(container);
    await userEvent.clear(field("Seed for Team 3"));
    await userEvent.type(field("Seed for Team 3"), "9");
    expect(screen.getByText("Enter 1 to 3.")).toBeTruthy();
    await userEvent.tab();
    expect(h.moveSeed).not.toHaveBeenCalled();
    await userEvent.clear(field("Seed for Team 3"));
    await userEvent.type(field("Seed for Team 3"), "1{Enter}");
    await said("Saved");
    expect(h.moveSeed.mock.calls).toEqual([[{ id: "t3", seed: 1 }]]);
    expect(seeds()).toEqual(["Team 3", "Team 1", "Team 2"]);
    await userEvent.click(undo());
    await said("Undone");
    expect(seeds()).toEqual(["Team 1", "Team 2", "Team 3"]);
  });

  it("asks before removing teams, which can't be undone", async () => {
    show("registration");
    await userEvent.click(screen.getByRole("checkbox", { name: "Select Team 1" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Select Team 2" }));
    await userEvent.click(screen.getByRole("button", { name: "Remove 2 teams" }));
    const dialog = within(screen.getByRole("alertdialog", { name: "Remove 2 teams?" }));
    expect(dialog.getByText("Team 4 moves up from the waitlist, seeded last. This can’t be undone.")).toBeTruthy();
    expect(dialog.getByText("Team 1, Team 2")).toBeTruthy();
    await userEvent.click(dialog.getByRole("button", { name: "Remove teams" }));
    expect(h.remove).toHaveBeenCalledWith({ eventId: "e1", teamIds: ["t1", "t2"] });
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Teams" })));
    expect(undo().disabled).toBe(true);
    expect(seeds()).toEqual(["Team 3"]);
  });

  it.each([
    [{ waitlist: true, count: 1, open: true, waiting: ["A"] }, "The team loses its place in line, and any behind move up."],
    [{ waitlist: false, count: 3, open: true, waiting: ["A", "B"] }, "The first 2 teams on the waitlist move up from the waitlist, seeded last."],
    [{ waitlist: false, count: 1, open: true, waiting: [] }, "Their spot opens up for other teams, and the teams below move up in the seeding."],
    [{ waitlist: false, count: 2, open: false, waiting: [] }, "The teams below move up in the seeding."],
  ])("explains what removing does: %j", (input, text) => {
    expect(removalEffect(input)).toBe(text);
  });

  it("won't take a limit below the teams it has", async () => {
    show("registration");
    await userEvent.clear(field("Most teams"));
    await userEvent.type(field("Most teams"), "2");
    await userEvent.tab();
    expect(screen.getByText("3 teams have signed up, so enter 3 or more.")).toBeTruthy();
    expect(h.update).not.toHaveBeenCalled();
    await userEvent.clear(field("Most teams"));
    await userEvent.type(field("Most teams"), "16");
    await userEvent.tab();
    expect(h.update).toHaveBeenCalledWith({ id: "e1", entryCap: 16 });
  });
});

describe("Prizes", () => {
  it("adds cash and other prizes, each saved once it says what it is", async () => {
    const { container } = show("prizes");
    expect(screen.getByText(/^No prizes yet/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Add prize" }));
    await userEvent.type(field("Amount"), "ten");
    await userEvent.tab();
    expect(screen.getByText("Enter a whole number of dollars.")).toBeTruthy();
    expect(h.update).not.toHaveBeenCalled();
    await userEvent.clear(field("Amount"));
    await userEvent.type(field("Amount"), "1,500");
    await userEvent.tab();
    expect(h.update).toHaveBeenLastCalledWith({ id: "e1", payouts: [{ place: 1, amount: 1500 }] });
    expect(screen.getByText("$1,500")).toBeTruthy();
    await said("Saved");

    await userEvent.click(screen.getByRole("button", { name: "Add prize" }));
    const second = within(screen.getByRole("group", { name: "2nd place" }));
    expect((second.getByRole("option", { name: "1st" }) as HTMLOptionElement).disabled).toBe(true);
    await userEvent.selectOptions(second.getByRole("combobox", { name: /^Type/ }), "item");
    await userEvent.type(second.getByRole("textbox", { name: /^Prize/ }), "Medals");
    await userEvent.type(second.getByRole("textbox", { name: /^Name/ }), "Runner-up");
    await userEvent.tab();
    await waitFor(() => expect(h.update).toHaveBeenLastCalledWith({ id: "e1", payouts: [{ place: 1, amount: 1500 }, { place: 2, item: "Medals", label: "Runner-up" }] }));
    await expectAccessible(container);
  });

  it("removes one, and Undo brings it back", async () => {
    merge({ payouts: [{ place: 1, amount: 500 }, { place: 2, item: "Medals" }] });
    show("prizes");
    await userEvent.click(screen.getByRole("button", { name: "Remove the 1st place prize" }));
    expect(h.update).toHaveBeenCalledWith({ id: "e1", payouts: [{ place: 2, item: "Medals" }] });
    expect(screen.queryByText(/^Cash total/)).toBeNull();
    await said("Saved");
    await userEvent.click(undo());
    await said("Undone");
    expect(screen.getByRole("group", { name: "1st place" })).toBeTruthy();
  });
});

describe("typing while the last change is still saving", () => {
  /** Holds saves back until the test lets them finish. */
  const hold = () => {
    const save = h.update.getMockImplementation()!;
    const waiting: (() => void)[] = [];
    h.update.mockImplementation(async (input) => { await new Promise<void>((resolve) => waiting.push(resolve)); return save(input); });
    return { finish: () => act(async () => waiting.shift()!()) };
  };

  it("keeps what is typed in a list", async () => {
    merge({ payouts: [{ place: 1, item: "Cup" }] });
    const saves = hold();
    show("prizes");
    await userEvent.type(field("Prize"), "s");
    await userEvent.type(field("Name"), "Win");
    expect(h.update).toHaveBeenCalledTimes(1);
    await saves.finish();
    await said("Saved");
    expect([field("Prize").value, field("Name").value]).toEqual(["Cups", "Win"]);
    await userEvent.type(field("Name"), "ners");
    await userEvent.tab();
    expect(h.update).toHaveBeenLastCalledWith({ id: "e1", payouts: [{ place: 1, item: "Cups", label: "Winners" }] });
  });

  it("keeps what is typed in a field", async () => {
    const saves = hold();
    show("details");
    await userEvent.type(field("Event name"), " A");
    await userEvent.tab();
    await userEvent.type(field("Event name"), "B");
    await saves.finish();
    await said("Saved");
    expect(field("Event name").value).toBe("Women’s Open AB");
  });

  it("keeps a row that failed to save, and tries again", async () => {
    merge({ payouts: [{ place: 1, item: "Cup" }] });
    h.update.mockRejectedValueOnce(new Error("The server is resting."));
    show("prizes");
    await userEvent.type(field("Prize"), "s");
    await userEvent.tab();
    await screen.findByRole("alert");
    expect(field("Prize").value).toBe("Cups");
    await userEvent.click(field("Prize"));
    await userEvent.tab();
    await said("Saved");
    expect(h.update).toHaveBeenCalledTimes(2);
  });
});

describe("Details", () => {
  it("saves the name, description and days, and undoes them", async () => {
    const { container } = show("details");
    await userEvent.type(field("Event name"), " A");
    await userEvent.tab();
    expect(h.update).toHaveBeenCalledWith({ id: "e1", name: "Women’s Open A" });
    await userEvent.selectOptions(screen.getByRole("combobox", { name: /^Number of days/ }), "2");
    await waitFor(() => expect(h.update).toHaveBeenLastCalledWith({ id: "e1", days: 2 }));
    await said("Saved");
    expect(screen.getByText("Each stage has a day, which you choose in its settings.")).toBeTruthy();
    await userEvent.click(undo());
    await waitFor(() => expect(h.update).toHaveBeenLastCalledWith({ id: "e1", days: 1 }));
    await expectAccessible(container);
  });

  it("leaves days out of a one-day tournament", () => {
    merge({ tournament: { id: "t1", name: "Summer", host: "Dana", startDate: "2027-06-18", endDate: "2027-06-18" } });
    show("details");
    expect(screen.queryByRole("combobox")).toBeNull();
  });
});
