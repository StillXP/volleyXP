// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

type Team = { id: string; name: string; status: string; createdAt: string; members: { user: { id: string; name: string } }[] };
const h = vi.hoisted(() => ({
  push: vi.fn(),
  pathname: "/event/e1/manage/registration",
  state: {} as { event: Record<string, unknown> | undefined; error: { data: { code: string } } | null; teams: unknown[]; format: EditedFormat & { teamSize?: number; entryCap?: number | null; days?: number }; templates: SavedTemplate[] },
  update: vi.fn(),
  setRegistration: vi.fn(),
  setPublished: vi.fn(),
  remove: vi.fn(),
  moveSeed: vi.fn(),
  addTeam: vi.fn(),
  deleteTeam: vi.fn(),
  saveFormat: vi.fn(),
  saveTemplate: vi.fn(),
  deleteTemplate: vi.fn(),
  stage: { data: undefined, incoming: undefined } as { data: StageData | undefined; incoming: IncomingTeams | undefined },
  fill: vi.fn(),
  clearStage: vi.fn(),
  setScore: vi.fn(),
  complete: vi.fn(),
  saveDetails: vi.fn(),
  preview: vi.fn(),
  move: vi.fn(),
  putBack: vi.fn(),
  warnings: [] as string[],
  schedules: [] as { key: string; start: number; minutes: number }[],
  redraw: [] as (() => void)[],
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: h.push }), usePathname: () => h.pathname }));
vi.mock("../lib/trpc", async () => {
  const { useEffect, useReducer } = await import("react");
  const mutation = (send: (input: unknown) => Promise<unknown>) => ({ useMutation: () => ({ mutateAsync: send, isPending: false, error: null }) });
  const invalidate = async () => h.redraw.forEach((f) => f());
  const readFormat = () => ({ teamSize: 2, entryCap: 16, days: 1, schedules: h.schedules, ...h.state.format, rules: { bestOf: 3, pointsToWin: 25, pointsToWinLastGame: 15 } });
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
      useUtils: () => ({ event: { getManaged: { invalidate }, getById: { invalidate }, getFormat: { invalidate, fetch: async () => readFormat() }, getProgress: { invalidate } }, team: { getByEvent: { invalidate } }, tournament: { getManaged: { invalidate } }, stage: { getManaged: { invalidate }, incoming: { invalidate } }, template: { listMine: { invalidate, fetch: async () => h.state.templates } } }),
      stage: {
        getManaged: query(() => ({ data: h.stage.data, error: null })), incoming: query(() => ({ data: h.stage.incoming })),
        fill: mutation((input) => h.fill(input)), clear: mutation((input) => h.clearStage(input)), saveDetails: mutation((input) => h.saveDetails(input)),
        previewSchedule: { useQuery: (input: unknown, { enabled }: { enabled: boolean }) => ({ data: enabled ? h.preview(input) : undefined }) },
      },
      match: { checkMove: { useQuery: (_input: unknown, { enabled }: { enabled: boolean }) => ({ data: enabled ? h.warnings : undefined }) }, move: mutation((input) => h.move(input)), putBack: mutation((input) => h.putBack(input)), setScore: mutation((input) => h.setScore(input)), complete: mutation((input) => h.complete(input)) },
      template: { listMine: query(() => ({ data: h.state.templates, error: null })), save: mutation((input) => h.saveTemplate(input)), delete: mutation((input) => h.deleteTemplate(input)) },
      event: {
        getManaged: query(() => ({ data: h.state.event, error: h.state.error, isLoading: !h.state.event && !h.state.error })),
        getFormat: query(() => ({ data: readFormat() })),
        getProgress: query(() => ({ data: undefined })),
        saveFormat: mutation((input) => h.saveFormat(input)),
        update: mutation((input) => h.update(input)),
        setRegistration: mutation((input) => h.setRegistration(input)),
        setPublished: mutation((input) => h.setPublished(input)),
      },
      team: { getByEvent: query(() => ({ data: h.state.teams })), remove: mutation((input) => h.remove(input)), moveSeed: mutation((input) => h.moveSeed(input)), create: mutation((input) => h.addTeam(input)), delete: mutation((input) => h.deleteTeam(input)) },
    },
  };
});

import type { EditedFormat } from "../lib/formatEdit";
import type { SavedTemplate } from "../lib/formatTemplates";
import { EventFormat } from "../components/manage/EventFormat";
import { EventDetails } from "../components/manage/EventDetails";
import { EventPrizes } from "../components/manage/EventPrizes";
import { EventRegistration, removalEffect } from "../components/manage/EventRegistration";
import { EventStage } from "../components/manage/EventStage";
import { ManageEvent } from "../components/manage/ManageEvent";
import type { IncomingTeams } from "../components/stage/StagePage";
import { fillSample, sampleFormats, sampleStageData, setSampleScore, startSample, type SampleEvent } from "../lib/sampleEvent";
import type { EnteredScore } from "../lib/scoreSheet";
import type { StageData } from "../lib/stageView";
import { expectAccessible } from "./a11y";

const team = (n: number, status = "REGISTERED", players = 2): Team => ({
  id: `t${n}`, name: `Team ${n}`, status, createdAt: `2027-05-${String(n + 2).padStart(2, "0")}T18:00:00.000Z`,
  members: Array.from({ length: players }, (_, i) => ({ user: { id: `u${n}-${i}`, name: `Player ${n}${"ab"[i]}` } })),
});
const merge = (change: object) => { h.state.event = { ...h.state.event, ...change }; };

let made = 0;
beforeEach(() => {
  vi.clearAllMocks();
  h.redraw = [];
  h.state = {
    error: null,
    format: { stages: [], courts: [] },
    templates: [],
    teams: [team(1), team(2), team(3, "REGISTERED", 1), team(4, "WAITLISTED", 0)],
    event: {
      id: "e1", name: "Women’s Open", description: "Open to all.", status: "REGISTRATION", teamSize: 2, entryCap: 3, firstDay: 1, days: 1, payouts: [], locked: false, stages: [], courts: [{ id: "c1", name: "Court 1" }, { id: "c2", name: "Court 2" }],
      tournament: { id: "t1", name: "Summer Sand Classic", host: "Dana Whitfield", startDate: "2027-06-18", endDate: "2027-06-20" },
    },
  };
  h.update.mockImplementation(async ({ id: _id, ...change }: { id: string }) => merge(change));
  h.saveFormat.mockImplementation(async ({ eventId: _id, ...format }: EditedFormat & { eventId: string }) => { h.state.format = { ...h.state.format, ...format }; });
  h.saveTemplate.mockImplementation(async (input: Omit<SavedTemplate, "id">) => {
    const old = h.state.templates.find((t) => t.name.toLowerCase() === input.name.toLowerCase());
    h.state.templates = [...h.state.templates.filter((t) => t !== old), { ...input, id: old?.id ?? `tpl-${++made}` }];
  });
  h.deleteTemplate.mockImplementation(async ({ id }: { id: string }) => { h.state.templates = h.state.templates.filter((t) => t.id !== id); });
  h.setRegistration.mockImplementation(async ({ open }: { open: boolean }) => merge({ status: open ? "REGISTRATION" : "SEEDING" }));
  h.setPublished.mockImplementation(async ({ published }: { published: boolean }) => merge({ status: published ? "PUBLISHED" : "DRAFT" }));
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
  it("is published before registration opens, and can be hidden again until then", async () => {
    merge({ status: "DRAFT" });
    show("registration");
    expect(screen.getByText(/Only you can see this event/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Open registration" })).toBeNull();
    await userEvent.click(screen.getAllByRole("button", { name: "Publish" })[0]!);
    expect(h.setPublished).toHaveBeenCalledWith({ id: "e1", published: true });
    await said("Published. Anyone can see it now.");
    expect(h.setRegistration).not.toHaveBeenCalled();
    expect(screen.getByText(/People can see this event/)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Open registration" }).length).toBeGreaterThan(0);
    await userEvent.click(screen.getAllByRole("menuitem", { name: "Unpublish", hidden: true })[0]!);
    expect(h.setPublished).toHaveBeenLastCalledWith({ id: "e1", published: false });
    await said("Unpublished. Only you can see it.");
    expect(screen.queryByRole("menuitem", { name: "Unpublish", hidden: true })).toBeNull();
  });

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

  it("keeps Start event in the menu until registration has closed", () => {
    merge({ stages: [{ id: "s1", name: "Pools", type: "POOL_PLAY", matches: 0, done: 0 }] });
    show("registration");
    expect(screen.queryByRole("button", { name: "Start event" })).toBeNull();
    expect(screen.getAllByRole("menuitem", { name: "Start event", hidden: true }).length).toBeGreaterThan(0);
    cleanup();
    merge({ status: "SEEDING" });
    show("registration");
    expect(screen.getByRole("button", { name: "Start event" })).toBeTruthy();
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
    merge({ status: "PUBLISHED" });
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

describe("Format templates", () => {
  const press = (name: string | RegExp) => userEvent.click(screen.getAllByRole("button", { name })[0]!);
  const dialog = () => within(screen.getByRole("dialog", { name: "Format templates" }));
  const pressIn = (name: string | RegExp) => userEvent.click(dialog().getByRole("button", { name }));
  const nameField = () => dialog().getByRole("textbox", { name: "Save this format as" }) as HTMLInputElement;
  const saved = (name: string, change: Partial<SavedTemplate> = {}): SavedTemplate => ({
    id: name, name, teamSize: 6, entryCap: 32, days: 2, stages: [{ key: "stage-1", name: "Pools", type: "POOL_PLAY", day: 2, poolSize: 4, matchFormat: { sets: 2, pointsToWin: 21 }, next: [] }], ...change,
  });
  const pools = { stages: [{ key: "p", name: "Pools", type: "POOL_PLAY" as const, day: 1, poolSize: 4, matchFormat: null, next: [] }], courts: [] };

  it("saves a format, then replaces it, and Undo takes both back", async () => {
    h.state.format = pools;
    const { container } = show("format");
    await press("Templates");
    expect(nameField().value).toBe("Women’s Open");
    expect(dialog().getByText("None yet.")).toBeTruthy();
    await expectAccessible(container);
    await pressIn("Save");
    expect(await dialog().findByText("Women’s Open saved. You can pick it when you create an event.")).toBeTruthy();
    expect(h.state.templates).toMatchObject([{ name: "Women’s Open", teamSize: 2, entryCap: 16, days: 1, stages: [{ key: "stage-1", matchFormat: { sets: 3, pointsToWin: 25 } }] }]);
    expect(dialog().getByText("Doubles · 16 teams · Round robin")).toBeTruthy();

    await userEvent.clear(nameField());
    await userEvent.type(nameField(), "women’s OPEN");
    expect(dialog().getByText("You already have “Women’s Open”. Saving replaces it.")).toBeTruthy();
    await userEvent.keyboard("{Enter}");
    expect(await dialog().findByText("women’s OPEN replaced.")).toBeTruthy();
    expect(h.state.templates.map((t) => t.name)).toEqual(["women’s OPEN"]);
    await expectAccessible(container);

    await pressIn("Done");
    await userEvent.click(undo());
    await waitFor(() => expect(h.state.templates.map((t) => t.name)).toEqual(["Women’s Open"]));
    await userEvent.click(undo());
    await waitFor(() => expect(h.state.templates).toEqual([]));
  });

  it("needs a name, and says when a save fails", async () => {
    h.state.format = pools;
    show("format");
    await press("Templates");
    await userEvent.clear(nameField());
    await pressIn("Save");
    expect(dialog().getByText("Enter a name for the template.")).toBeTruthy();
    await userEvent.click(nameField());
    await userEvent.paste("x".repeat(61));
    await pressIn("Save");
    expect(dialog().getByText("Use 60 characters or fewer.")).toBeTruthy();
    expect(h.saveTemplate).not.toHaveBeenCalled();
    await userEvent.clear(nameField());
    await userEvent.type(nameField(), "Ours");
    h.saveTemplate.mockRejectedValueOnce(new Error());
    await pressIn("Save");
    expect(await dialog().findByText("That didn’t work. Check your connection and try again.")).toBeTruthy();
    expect(undo().disabled).toBe(true);
  });

  it("starts an empty event from a template, and Undo takes away its stages and sizes", async () => {
    h.state.templates = [saved("Weekend")];
    h.state.teams = [];
    h.state.format = { stages: [], courts: [], entryCap: null };
    show("format");
    await press("Use a template");
    expect(dialog().getByText("Add a stage first, then you can save this format as a template.")).toBeTruthy();
    expect(dialog().getByText("Sixes · 32 teams · Round robin · 2 days")).toBeTruthy();
    await pressIn("Apply");
    expect(screen.queryByRole("dialog")).toBeNull();
    await said("Weekend applied. The event is now sixes, with up to 32 teams.");
    expect(h.saveFormat.mock.lastCall![0]).toMatchObject({ teamSize: 6, entryCap: 32, days: 2, courts: [], stages: [{ name: "Pools", day: 2 }] });
    await waitFor(() => expect(document.activeElement?.textContent).toBe("Templates"));
    await userEvent.click(undo());
    await waitFor(() => expect(h.state.format).toMatchObject({ stages: [], teamSize: 2, entryCap: null, days: 1 }));
  });

  it("keeps the size of teams that signed up, and leaves sizes out of later edits", async () => {
    h.state.templates = [saved("Small", { entryCap: 2 })];
    h.state.format = pools;
    show("format");
    await press("Templates");
    await pressIn("Apply");
    await said("Small applied. Undo brings back the old format. The event stayed doubles, since teams have signed up. The limit is 3 teams, since that many have signed up.");
    expect(h.saveFormat.mock.lastCall![0]).toMatchObject({ teamSize: 2, entryCap: 3 });
    await press("Add stage");
    await userEvent.click(screen.getAllByRole("menuitem", { name: "Add single elimination", hidden: true })[0]!);
    await waitFor(() => expect(h.saveFormat).toHaveBeenCalledTimes(2));
    expect(h.saveFormat.mock.lastCall![0]).not.toHaveProperty("entryCap");
  });

  it("deletes a template, and Undo brings it back", async () => {
    h.state.templates = [saved("A"), saved("B")];
    h.state.format = pools;
    show("format");
    await press("Templates");
    await pressIn("Delete A");
    expect(await dialog().findByText("A deleted. Undo on the page brings it back.")).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(dialog().getByRole("button", { name: "Delete B" })));
    await pressIn("Delete B");
    await waitFor(() => expect(document.activeElement).toBe(dialog().getByRole("heading", { name: "Your templates" })));
    await pressIn("Done");
    await userEvent.click(undo());
    await waitFor(() => expect(h.state.templates.map((t) => t.name)).toEqual(["B"]));
  });

  it("can save a format but not replace it once matches are made", async () => {
    merge({ locked: true, status: "IN_PROGRESS" });
    h.state.templates = [saved("Weekend")];
    h.state.format = pools;
    show("format");
    await press("Templates");
    expect(dialog().getByText("Matches have started, so this event’s format can’t change.")).toBeTruthy();
    expect(dialog().queryByRole("button", { name: "Apply" })).toBeNull();
    expect(dialog().getByRole("button", { name: "Save" })).toBeTruthy();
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

describe("a stage's page", () => {
  let sample: SampleEvent;
  let wide = true;
  const draw = () => { h.stage.data = sampleStageData(sample.stages[0]!); };
  beforeEach(() => {
    wide = true;
    vi.spyOn(window, "matchMedia").mockImplementation((query) => ({ matches: wide, media: query, addEventListener: () => {}, removeEventListener: () => {} }) as never);
    sample = startSample();
    draw();
    h.state.format = { stages: sampleFormats.brackets.stages, courts: [] };
    h.stage.incoming = { waitingFor: [], problem: null, teams: sample.teams.map((teamId) => ({ teamId, name: `Team ${teamId}`, from: "Registration" })) };
    h.fill.mockImplementation(async () => { sample = fillSample(sample, "pools"); draw(); merge({ locked: true, status: "IN_PROGRESS" }); });
    h.clearStage.mockImplementation(async () => { sample = startSample(); draw(); merge({ locked: false, status: "SEEDING" }); });
    h.setScore.mockImplementation(async ({ matchId, sets, forfeitWinnerId }: { matchId: string } & EnteredScore) => {
      const next = setSampleScore(sample, "pools", matchId, { sets, forfeitWinnerId });
      if ("problem" in next) throw new Error(next.problem);
      sample = next;
      draw();
    });
    h.saveDetails.mockResolvedValue({ before: [] });
  });
  afterEach(() => { vi.mocked(window.matchMedia).mockRestore(); });
  const open = (id = "pools") => {
    h.pathname = `/event/e1/manage/format/${id}`;
    return render(<ManageEvent id="e1"><EventStage stageId={id} /></ManageEvent>);
  };
  const press = (name: string) => userEvent.click(screen.getAllByRole("button", { name })[0]!);

  it("confirms exactly the teams it showed, and Undo takes them back out", async () => {
    const { container } = open();
    await expectAccessible(container);
    await press("Confirm 16 teams");
    expect(h.fill).toHaveBeenCalledWith({ stageId: "pools", teamIds: startSample().teams });
    await said("16 teams are in Pools.");
    // A sheet and standings for each of 4 pools.
    expect(screen.getAllByRole("table")).toHaveLength(8);
    await userEvent.click(undo());
    expect(h.clearStage).toHaveBeenCalledWith({ stageId: "pools" });
    await waitFor(() => expect(screen.queryByRole("table")).toBeNull());
  });

  it("saves a score against the one it showed, and says in the dialog why it couldn't", async () => {
    sample = fillSample(sample, "pools");
    draw();
    open();
    await userEvent.click(screen.getAllByRole("button", { name: "Enter score" })[0]!);
    const dialog = within(screen.getByRole("dialog", { name: "Pool A" }));
    await userEvent.type(dialog.getAllByLabelText("Set 1")[0]!, "21");
    await userEvent.type(dialog.getAllByLabelText("Set 1")[1]!, "15");
    h.setScore.mockRejectedValueOnce(new Error("This score changed while you were editing it. Close it and look again."));
    await userEvent.click(dialog.getByRole("button", { name: "Save score" }));
    await waitFor(() => expect(dialog.getByRole("alert").textContent).toMatch(/changed while/));
    await userEvent.click(dialog.getByRole("button", { name: "Save score" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Pool A" })).toBeNull());
    const set = { team1Score: 21, team2Score: 15 };
    expect(h.setScore).toHaveBeenLastCalledWith({ matchId: "Pool A-0", sets: [set], forfeitWinnerId: null, from: [], fromWinnerId: null });
    await userEvent.click(undo());
    expect(h.setScore).toHaveBeenLastCalledWith({ matchId: "Pool A-0", sets: [], forfeitWinnerId: null, from: [set] });
  });

  it("sets when a stage starts and how long its matches get, and Undo puts them back", async () => {
    sample = fillSample(sample, "pools");
    draw();
    const slot = { matchId: "Pool A-0", courtId: "c1", time: null, movedByHand: false };
    h.saveDetails.mockResolvedValue({ before: [slot] });
    h.preview.mockReturnValue({ matches: 24, courts: 2, from: { minute: 540, later: 0 }, to: { minute: 1080, later: 0 }, moved: 1, shared: true });
    const { container } = open();
    await userEvent.click(screen.getByRole("button", { name: "Settings" }));
    const dialog = within(screen.getByRole("dialog", { name: "Stage settings" }));
    expect(dialog.getByText(/^Choose when the first match starts/)).toBeTruthy();
    await userEvent.type(dialog.getByRole("combobox", { name: /^First match/ }), "9:00 AM");
    await userEvent.click(await screen.findByRole("option", { name: "9:00 AM" }));
    expect(dialog.getByText("24 matches on 2 courts, from 9:00 AM to 6:00 PM. Times these courts are already taken are skipped. Matches you moved yourself stay where they are.")).toBeTruthy();
    const length = dialog.getByRole("textbox", { name: /^Time for each match/ });
    await userEvent.clear(length);
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    expect(dialog.getByText("Enter 5 to 480 minutes.")).toBeTruthy();
    expect(h.saveDetails).not.toHaveBeenCalled();
    await userEvent.type(length, "50");
    await expectAccessible(container);
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    expect(h.saveDetails).toHaveBeenLastCalledWith(expect.objectContaining({ stageId: "pools", schedule: { start: 540, minutes: 50 } }));
    await said("Saved");
    await userEvent.click(undo());
    expect(h.saveDetails).toHaveBeenLastCalledWith(expect.objectContaining({ schedule: null, slots: [slot] }));
  });

  it("says what is missing before matches can have times", async () => {
    merge({ scheduleProblem: "Set the tournament’s dates to give matches a court and time." });
    sample = fillSample(sample, "pools");
    draw();
    open();
    expect(screen.queryByRole("button", { name: "Change court or time" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(screen.getByText(/^Set the tournament’s dates/)).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: /^First match/ })).toBeNull();
  });

  it("moves one match, warns about what it runs into, and undoes it", async () => {
    sample = fillSample(sample, "pools");
    draw();
    h.stage.data = { ...h.stage.data!, matches: h.stage.data!.matches.map((m, i) => (i === 0 ? { ...m, court: { id: "c1", name: "Court 1" }, scheduledTime: "2027-06-18T14:00:00Z", startMinute: 540 } : m)) };
    merge({ courts: [{ id: "c1", name: "Court 1" }, { id: "c2", name: "Court 2" }] });
    h.warnings = ["Court 2 also has A vs B at 9:00 AM."];
    const slot = { matchId: "Pool A-0", courtId: "c1", time: "2027-06-18T14:00:00.000Z", movedByHand: false };
    h.move.mockResolvedValue({ before: [slot] });
    open();
    await press("Change court or time");
    const dialog = within(screen.getByRole("dialog", { name: "Court and time" }));
    expect(dialog.queryByText(/also has/)).toBeNull();
    expect(dialog.getByRole("checkbox", { name: /^Move later matches/ })).toBeTruthy();
    await userEvent.selectOptions(dialog.getByRole("combobox", { name: /^Court/ }), "c2");
    expect(dialog.getByText("Court 2 also has A vs B at 9:00 AM.")).toBeTruthy();
    // On another court, there is nothing after it to move along.
    expect(dialog.queryByRole("checkbox", { name: /^Move later matches/ })).toBeNull();
    await expectAccessible(document.body);
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    expect(h.move).toHaveBeenCalledWith(expect.objectContaining({ matchId: "Pool A-0", courtId: "c2", minute: 540, moveLater: false }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await userEvent.click(undo());
    expect(h.putBack).toHaveBeenCalledWith({ tournamentId: "t1", slots: [slot] });
  });

  it("opens a match's court and time from its score", async () => {
    sample = fillSample(sample, "pools");
    draw();
    open();
    await press("Enter score");
    await userEvent.click(within(screen.getByRole("dialog", { name: "Pool A" })).getByRole("button", { name: "Change court or time" }));
    expect(screen.getByRole("dialog", { name: "Court and time" })).toBeTruthy();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
  });

  it("scores a pool's match from its place on the sheet", async () => {
    sample = fillSample(sample, "pools");
    draw();
    const { container } = open();
    const [first] = h.stage.data!.matches;
    const [one, two] = [first!.team1!.name, first!.team2!.name];
    await expectAccessible(container);
    const cell = () => screen.getByRole("button", { name: new RegExp(`^${two} (against|lost to) ${one}\\b`) });
    await userEvent.click(cell());
    const dialog = within(screen.getByRole("dialog", { name: "Pool A" }));
    for (const label of ["Set 1", "Set 2"]) {
      await userEvent.type(dialog.getAllByLabelText(label)[0]!, "21");
      await userEvent.type(dialog.getAllByLabelText(label)[1]!, "15");
    }
    await userEvent.click(dialog.getByRole("button", { name: "Save score" }));
    await waitFor(() => expect(cell().textContent).toContain("lost to"));
  });

  it("lists each pool's matches once on a phone, to press for their score", async () => {
    wide = false;
    sample = fillSample(sample, "pools");
    draw();
    // The sample's pools have their names as ids, and a real id has no spaces.
    const id = (poolId: string | null) => poolId && poolId.replace(" ", "-");
    h.stage.data = { pools: h.stage.data!.pools.map((p) => ({ ...p, id: id(p.id)! })), matches: h.stage.data!.matches.map((m) => ({ ...m, poolId: id(m.poolId) })) };
    const { container } = open();
    expect(screen.queryByRole("table")).toBeNull();
    const rows = within(screen.getByRole("list", { name: "Pool A matches" })).getAllByRole("button");
    expect(rows).toHaveLength(h.stage.data!.matches.filter((m) => m.poolId === h.stage.data!.pools[0]!.id).length);
    expect(screen.getByRole("list", { name: "Pool A standings" })).toBeTruthy();
    await expectAccessible(container);
    await userEvent.click(rows[1]!);
    expect(screen.getByRole("dialog", { name: "Pool A" })).toBeTruthy();
  });

  it("records a forfeit with the sets so far, shows it again, and Undo takes it back", async () => {
    sample = fillSample(sample, "pools");
    draw();
    const [first] = h.stage.data!.matches;
    const { container } = open();
    const dialog = () => within(screen.getByRole("dialog", { name: "Pool A" }));
    const forfeit = () => dialog().getByLabelText("Forfeit");
    await userEvent.click(screen.getAllByRole("button", { name: "Enter score" })[0]!);
    await userEvent.selectOptions(forfeit(), `By ${first!.team2!.name}`);
    expect(dialog().getByText(`${first!.team1!.name} won by forfeit.`)).toBeTruthy();
    await expectAccessible(container);
    // Sets that decide the match leave nothing to forfeit.
    for (const [i, score] of ["21", "21"].entries()) {
      await userEvent.type(dialog().getAllByLabelText(`Set ${i + 1}`)[0]!, score);
      await userEvent.type(dialog().getAllByLabelText(`Set ${i + 1}`)[1]!, "15");
    }
    await userEvent.click(dialog().getByRole("button", { name: "Save score" }));
    expect(dialog().getByRole("alert").textContent).toMatch(/can’t be a forfeit/);
    for (const field of dialog().getAllByLabelText("Set 2")) await userEvent.clear(field);
    await userEvent.click(dialog().getByRole("button", { name: "Save score" }));
    await said(`Pool A: ${first!.team1!.name} won by forfeit.`);
    const set = { team1Score: 21, team2Score: 15 };
    expect(h.setScore).toHaveBeenLastCalledWith({ matchId: "Pool A-0", sets: [set], forfeitWinnerId: first!.team1Id, from: [], fromWinnerId: null });

    await userEvent.click(screen.getByRole("button", { name: `${first!.team1!.name} won against ${first!.team2!.name} by forfeit` }));
    expect((forfeit() as HTMLSelectElement).value).toBe("2");
    await userEvent.click(dialog().getByRole("button", { name: "Clear score" }));
    await userEvent.click(undo());
    expect(h.setScore).toHaveBeenLastCalledWith({ matchId: "Pool A-0", sets: [set], forfeitWinnerId: first!.team1Id, from: [] });
  });

  it("goes back to the format, and says when the stage is gone", async () => {
    const { unmount } = open();
    await press("Back to format");
    expect(h.push).toHaveBeenLastCalledWith("/event/e1/manage/format");
    unmount();
    open("nope");
    expect(screen.getByText("This stage isn’t in the event’s format any more.")).toBeTruthy();
  });
});
