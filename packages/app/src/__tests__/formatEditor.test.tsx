// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({ wide: true }));
vi.mock("../lib/useWide", () => ({ useWide: () => h.wide }));

import { FormatEditor } from "../components/format/FormatEditor";
import { stagesInput } from "../lib/eventFormat";
import type { EditedFormat } from "../lib/formatEdit";
import { sampleFormats } from "../lib/sampleEvent";
import { expectAccessible } from "./a11y";

let now: EditedFormat;
const say = vi.fn();
const eventCourts = [1, 2, 3].map((n) => ({ id: `c${n}`, name: `Court ${n}` }));
function Page({ start, days = 1, editable = true }: { start: EditedFormat; days?: number; editable?: boolean }) {
  const [format, setFormat] = useState(start);
  now = format;
  return (
    <FormatEditor format={format} entrants={16} rules={{ bestOf: 3, pointsToWin: 21, pointsToWinLastGame: 15 }} days={{ count: days, first: null }} eventCourts={eventCourts} courtsLink="Courts" editable={editable}
      onChange={(next, said) => { expect(stagesInput.safeParse(next.stages).success).toBe(true); setFormat(next); say(said); }} onSay={say} />
  );
}
/** The sample with nothing sent to the Silver bracket yet. */
const loose: EditedFormat = { stages: sampleFormats.brackets.stages.map((s) => ({ ...s, next: "next" in s ? s.next.filter((l) => l.to !== "silver") : [] })) as EditedFormat["stages"], courts: [] };
const show = (props: Partial<React.ComponentProps<typeof Page>> = {}) => render(<Page start={{ stages: sampleFormats.brackets.stages, courts: [] }} {...props} />);
const stage = (key: string) => now.stages.find((s) => s.key === key)!;
const canvas = () => screen.getByRole("group", { name: /^Format canvas/ });
const name = (text: string) => screen.getByRole("button", { name: text });
const panel = () => within(screen.getByRole("complementary", { name: "Stage settings" }));
const field = (label: string, within_ = panel()) => within_.getAllByLabelText(label)[0] as HTMLInputElement;
const items = (menu: string) => within(screen.getByRole("menu", { name: menu, hidden: true })).getAllByRole("menuitem", { hidden: true });

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 1200 });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 800 });
  HTMLElement.prototype.setPointerCapture ??= () => {};
  Element.prototype.scrollTo ??= () => {};
});
afterEach(() => { cleanup(); h.wide = true; say.mockClear(); });

describe("one stage", () => {
  it("opens its settings from its card, and saves each field when you leave it", async () => {
    const { container } = show();
    await userEvent.click(screen.getByRole("article", { name: "Pools" }));
    expect(document.activeElement).toBe(panel().getByRole("heading", { name: "Pools" }));
    expect(name("Pools").getAttribute("aria-pressed")).toBe("true");
    expect(panel().getByText("16 teams make 4 pools of 4.")).toBeTruthy();
    await expectAccessible(container);

    await userEvent.clear(field("Stage name"));
    await userEvent.type(field("Stage name"), "Morning pools{Enter}");
    expect(stage("pools").name).toBe("Morning pools");
    await userEvent.selectOptions(field("Max teams per pool"), "8");
    expect(panel().getByText("16 teams make 2 pools of 8.")).toBeTruthy();
    await userEvent.selectOptions(field("Length"), "2");
    expect(field("Last set").disabled).toBe(true);
    await userEvent.clear(field("Points to win"));
    await userEvent.type(field("Points to win"), "250");
    await userEvent.tab();
    expect(panel().getByText("1 to 99")).toBeTruthy();
    expect(stage("pools").matchFormat).toEqual({ sets: 2, pointsToWin: 21 });
    await userEvent.click(field("Court 2"));
    expect(now.courts).toEqual([{ key: "pools", courtIds: ["c1", "c3"] }]);
    await userEvent.click(field("Court 3"));
    expect(within(screen.getByRole("article", { name: "Morning pools" })).getByText("Court 1")).toBeTruthy();
    await userEvent.selectOptions(field("4th"), "Gold bracket");
    expect(stage("pools").next.find((l) => l.place === 4)!.to).toBe("gold");
  });

  it("shows an error while no court is selected, and saves once one is", async () => {
    const { container } = show();
    await userEvent.click(name("Pools"));
    const error = () => panel().queryByText("Select at least one court. This isn’t saved until you do.");
    await userEvent.click(field("All of this event’s courts"));
    expect(["Court 1", "Court 2", "Court 3"].map((c) => field(c).checked)).toEqual([false, false, false]);
    expect(panel().getByRole("group", { name: "Courts" }).getAttribute("aria-describedby")).toBe(error()!.id);
    expect(say).not.toHaveBeenCalled();
    await expectAccessible(container);
    await userEvent.click(field("Court 2"));
    expect(error()).toBeNull();
    expect(now.courts).toEqual([{ key: "pools", courtIds: ["c2"] }]);
    // The last one can be cleared too, and what is saved stays until there is another.
    await userEvent.click(field("Court 2"));
    expect(error()).toBeTruthy();
    expect(now.courts).toEqual([{ key: "pools", courtIds: ["c2"] }]);
    await userEvent.click(field("All of this event’s courts"));
    expect(now.courts).toEqual([]);
  });

  it("names the stage left without a court when several are picked", async () => {
    const user = userEvent.setup();
    show({ start: { stages: sampleFormats.brackets.stages, courts: [{ key: "gold", courtIds: ["c1"] }] } });
    await user.click(name("Gold bracket"));
    await user.keyboard("{Shift>}");
    await user.click(name("Silver bracket"));
    await user.keyboard("{/Shift}");
    await user.click(field("Court 1"));
    expect(panel().getByText("Select at least one court for Gold bracket. This isn’t saved until you do.")).toBeTruthy();
    await user.click(field("Court 2"));
    expect(now.courts).toEqual([{ key: "gold", courtIds: ["c2"] }, { key: "silver", courtIds: ["c2", "c3"] }]);
  });

  it("saves what was being typed when Escape closes it, and goes back to the card", async () => {
    show();
    await userEvent.click(name("Gold bracket"));
    await userEvent.type(field("Stage name"), " A");
    await userEvent.keyboard("{Escape}");
    expect(stage("gold").name).toBe("Gold bracket A");
    expect(screen.queryByRole("complementary")).toBeNull();
    await vi.waitFor(() => expect(document.activeElement).toBe(name("Gold bracket A")));
  });

  it("changes rounds and the losers bracket", async () => {
    const { container } = show();
    await userEvent.click(name("Gold bracket"));
    await userEvent.click(field("Different format in the losers bracket"));
    expect(stage("gold").matchFormat!.losers).toBeUndefined();
    await userEvent.click(panel().getByRole("button", { name: "Add a round change" }));
    const change = within(panel().getByRole("group", { name: "From the winners semifinals" }));
    expect((field("From", change) as unknown as HTMLSelectElement).selectedOptions[0]!.textContent).toBe("Winners semifinals on");
    await userEvent.selectOptions(field("From", change), "Grand final");
    expect(stage("gold").matchFormat!.rounds).toMatchObject([{ side: "winners", roundsFromEnd: 0, sets: 5 }]);
    await expectAccessible(container);
    await userEvent.click(panel().getByRole("button", { name: "Remove the change from the grand final" }));
    expect(stage("gold").matchFormat!.rounds).toBeUndefined();
  });

  it("can be deleted, and a stage without teams can be fed or go first", async () => {
    show();
    await userEvent.click(name("Pools"));
    await userEvent.click(panel().getByRole("button", { name: "Delete stage" }));
    expect(say).toHaveBeenLastCalledWith("Pools deleted. Undo brings it back.");
    expect(screen.queryByRole("complementary")).toBeNull();
    await userEvent.click(name("Silver bracket"));
    await userEvent.selectOptions(field("Teams come from"), "Gold bracket");
    expect(stage("gold").next.map((l) => l.place)).toEqual([1, 2]);
    expect(panel().getByText("Teams come from Winner, Runner-up in Gold bracket.")).toBeTruthy();
    await userEvent.click(name("Gold bracket"));
    await userEvent.selectOptions(field("Winner"), "Finished");
    await userEvent.selectOptions(field("Runner-up"), "Finished");
    await userEvent.click(name("Silver bracket"));
    await userEvent.selectOptions(field("Teams come from"), "Registration");
    expect(now.stages.map((s) => s.key)).toEqual(["silver", "gold"]);
  });
});

describe("several stages", () => {
  it("changes them together, and says what differs", async () => {
    const user = userEvent.setup();
    const { container } = show({ days: 2 });
    await user.click(name("Gold bracket"));
    await user.keyboard("{Shift>}");
    await user.click(screen.getByRole("article", { name: "Silver bracket" }));
    await user.keyboard("{/Shift}");
    expect(panel().getByRole("heading", { name: "2 stages selected" })).toBeTruthy();
    expect(field("Stage name").disabled).toBe(true);
    expect((field("Length") as unknown as HTMLSelectElement).selectedOptions[0]!.textContent).toBe("Mixed");
    expect(field("Points to win").placeholder).toBe("Mixed");
    expect(field("Different format in the losers bracket").disabled).toBe(true);
    await expectAccessible(container);
    await user.selectOptions(field("Day"), "2");
    expect(now.stages.map((s) => s.day)).toEqual([1, 2, 2]);
    await user.type(field("Points to win"), "15{Enter}");
    expect([stage("gold"), stage("silver")].map((s) => s.matchFormat!.pointsToWin)).toEqual([15, 15]);
    await user.selectOptions(field("Format"), "Single elimination");
    const semis = panel().getByRole("group", { name: "From the semifinals" });
    expect(within(semis).getByText("Only in Silver bracket.")).toBeTruthy();
    // Shift-click takes one out again, and the background clears the rest.
    await user.keyboard("{Shift>}");
    await user.click(name("Silver bracket"));
    await user.keyboard("{/Shift}");
    expect(panel().getByRole("heading", { name: "Gold bracket" })).toBeTruthy();
    await user.click(screen.getByRole("group", { name: /^Format canvas/ }));
    expect(screen.queryByRole("complementary")).toBeNull();
  });
});

describe("adding and connecting", () => {
  it("offers new stages, and the ones that can come next", async () => {
    show();
    // The Silver bracket is in the same round.
    expect(items("After Gold bracket")).toHaveLength(3);
    cleanup();
    show({ start: loose });
    expect(items("After Gold bracket").map((i) => i.textContent)).toEqual(["Add round robin", "Add single elimination", "Add double elimination", "Connect to Silver bracket"]);
    await userEvent.click(items("After Gold bracket")[3]!);
    expect(say).toHaveBeenLastCalledWith("Winner and Runner-up from Gold bracket go to Silver bracket.");
    // Once connected, it isn't offered again. Closing the settings leaves one menu of that name.
    await userEvent.click(panel().getByRole("button", { name: /^Close/ }));
    expect(items("After Gold bracket")).toHaveLength(3);
    // Pools has places left for Silver, and already goes to Gold.
    expect(items("After Pools").slice(3).map((i) => i.textContent)).toEqual(["Connect to Silver bracket"]);
    cleanup();
    show();
    await userEvent.click(items("After Pools")[0]!);
    expect(say).toHaveBeenLastCalledWith("Every place in Pools already goes somewhere. Change one in its settings first.");
    await userEvent.click(items("Add a stage")[0]!);
    expect(panel().getByRole("heading", { name: "Pools 2" })).toBeTruthy();
    expect(within(screen.getByRole("article", { name: "Pools 2" })).getByText("No teams come here yet")).toBeTruthy();
  });

  it("connects by dragging from the + to a card, and does nothing in space", async () => {
    show({ start: loose });
    const plus = screen.getByRole("button", { name: "Add or connect a stage after Gold bracket" });
    const at = (type: string, clientX: number, over: Element | null, target: EventTarget = window) => act(async () => {
      document.elementFromPoint = () => over;
      target.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX, clientY: 100, button: 0 }), { pointerId: 1, isPrimary: true }));
      await new Promise((r) => setTimeout(r));
    });
    const silver = screen.getByRole("article", { name: "Silver bracket" });
    await at("pointerdown", 100, null, plus);
    await at("pointermove", 200, silver);
    expect(silver.className).toContain("picked");
    expect(silver.className).not.toContain("off");
    expect(screen.getByRole("article", { name: "Pools" }).className).toContain("off");
    await at("pointerup", 200, silver);
    expect(stage("gold").next.map((l) => l.to)).toEqual(["silver", "silver"]);
    expect(silver.className).not.toContain("picked");
    expect(screen.getByRole("article", { name: "Pools" }).className).not.toContain("off");

    await at("pointerdown", 100, null, plus);
    await at("pointermove", 300, null);
    await at("pointerup", 300, null);
    expect(plus.getAttribute("aria-expanded")).toBe("false");
    expect(say).toHaveBeenCalledTimes(1);

    // Its menu closes at a press anywhere else. The test browser has no popovers, so the menu is told it opened.
    act(() => { plus.closest("[data-canvas-tools]")!.querySelector("[popover]")!.dispatchEvent(Object.assign(new Event("toggle"), { newState: "open" })); });
    expect(plus.getAttribute("aria-expanded")).toBe("true");
    await at("pointerdown", 500, null, canvas());
    expect(plus.getAttribute("aria-expanded")).toBe("false");
  });

  it("only shows the format once it can't change", () => {
    show({ editable: false });
    expect(screen.queryByRole("button", { name: "Pools" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Add/ })).toBeNull();
  });
});

describe("on a phone", () => {
  it("is a list, with a stage's settings in a sheet", async () => {
    h.wide = false;
    const { container } = show();
    expect(screen.queryByRole("group", { name: /^Format canvas/ })).toBeNull();
    await userEvent.click(name("Silver bracket"));
    const sheet = within(screen.getByRole("dialog", { name: "Silver bracket" }));
    expect(sheet.queryByText(/^Shift-click/)).toBeNull();
    await userEvent.selectOptions(sheet.getByLabelText("Format"), "Round robin");
    expect(stage("silver").poolSize).toBe(4);
    await expectAccessible(container);
    await userEvent.click(sheet.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
