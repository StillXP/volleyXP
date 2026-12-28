// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { FormatView } from "../components/format/FormatView";
import { fillSample, playSampleRound, sampleFinished, sampleFormats, sampleProgress, startSample, type SampleEvent } from "../lib/sampleEvent";
import { expectAccessible } from "./a11y";

const rules = { bestOf: 3, pointsToWin: 21, pointsToWinLastGame: 15 };
const { stages } = sampleFormats.brackets;
const view = (props: Partial<React.ComponentProps<typeof FormatView>> = {}) =>
  render(<FormatView stages={stages} entrants={16} rules={rules} days={{ count: 1, first: null }} canvas {...props} />);
const card = (name: string) => within(screen.getByRole("article", { name }));
const canvas = () => screen.getByRole("group", { name: /^Format canvas/ });
const world = () => canvas().firstElementChild as HTMLElement;
const zoom = () => Number(/scale\(([\d.]+)\)/.exec(world().style.transform)![1]);
const shift = () => /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(world().style.transform)!.slice(1).map(Number) as [number, number];

beforeAll(() => {
  // jsdom has no layout, so the canvas is given a size.
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 1200 });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 800 });
  HTMLElement.prototype.setPointerCapture ??= () => {};
  Element.prototype.scrollTo ??= () => {};
});
beforeEach(() => void vi.clearAllMocks());
afterEach(cleanup);

const finish = (event: SampleEvent, id: string) => {
  while (!sampleFinished(event.stages.find((s) => s.id === id)!)) event = playSampleRound(event, id);
  return event;
};

describe("the format canvas", () => {
  it("shows each stage's settings and where its teams come from", async () => {
    const { container } = view();
    const rows = (name: string) => card(name).getAllByRole("term").map((t) => `${t.textContent}: ${t.nextElementSibling!.textContent}`);
    expect(rows("Pools")).toEqual(["Format: Round robin", "Pools: 4 pools of 4", "Matches: Best of 3 to 21"]);
    expect(rows("Gold bracket")).toContain("Losers bracket: 1 set to 28");
    expect(card("Silver bracket").getByText("Teams: 3rd, 4th from Pools")).toBeTruthy();
    await expectAccessible(container);
  });

  it("opens a stage to its pools or matches, one or all of them", async () => {
    const { container } = view();
    await userEvent.click(card("Pools").getByRole("button", { name: "Show pools in Pools" }));
    expect(card("Pools").getByRole("heading", { name: "Pool A" }).nextElementSibling!.textContent).toBe("Seed 1Seed 8Seed 9Seed 16");
    expect(screen.queryByText("Winner of W1")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Expand all" }));
    const final = within(card("Silver bracket").getByRole("region", { name: "Final, Best of 3 to 21" }));
    expect(final.getByRole("listitem").textContent).toBe("W7Winner of W5Winner of W6");
    expect(card("Gold bracket").getByRole("region", { name: "Losers final, 1 set to 28" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Collapse all" }));
    expect((screen.getByRole("button", { name: "Expand all" }) as HTMLButtonElement).disabled).toBe(true);
    await expectAccessible(container);
    await userEvent.click(screen.getByRole("button", { name: "Collapse all" }));
    expect(screen.queryByRole("heading", { name: "Pool A" })).toBeNull();
  });

  it("fits everything, then zooms and moves by button, key, wheel and drag", async () => {
    view();
    expect(zoom()).toBe(1);
    await userEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    expect(screen.getByText("80%")).toBeTruthy();

    const [x, y] = shift();
    fireEvent.keyDown(canvas(), { key: "ArrowRight" });
    expect(shift()).toEqual([x - 60, y]);
    fireEvent.wheel(canvas(), { deltaX: 10, deltaY: 20 });
    expect(shift()).toEqual([x - 70, y - 20]);
    fireEvent.wheel(canvas(), { deltaY: -50, ctrlKey: true });
    expect(zoom()).toBeGreaterThan(0.88);

    const from = shift();
    const point = (type: string, clientX: number, clientY: number) => act(() => {
      canvas().dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX, clientY, button: 0 }), { pointerId: 1 }));
    });
    point("pointerdown", 100, 100);
    point("pointermove", 102, 101); // a wobble, not a drag
    expect(shift()).toEqual(from);
    point("pointermove", 150, 80);
    point("pointerup", 150, 80);
    expect(shift()).toEqual([from[0] + 50, from[1] - 20]);

    // The button works right after a drag.
    const fit = screen.getByRole("button", { name: "Fit" });
    act(() => void fit.dispatchEvent(Object.assign(new MouseEvent("pointerdown", { bubbles: true, button: 0 }), { pointerId: 1 })));
    fireEvent.click(fit, { detail: 1 });
    expect(zoom()).toBe(1);
  });

  it("doesn't open a card that was only dragged", () => {
    view();
    const toggle = card("Pools").getByRole("button", { name: "Show pools in Pools" });
    const point = (type: string, clientX: number) => act(() => {
      toggle.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX, clientY: 0, button: 0 }), { pointerId: 1 }));
    });
    point("pointerdown", 0);
    point("pointermove", 40);
    point("pointerup", 40);
    fireEvent.click(toggle, { detail: 1 });
    expect(screen.queryByRole("heading", { name: "Pool A" })).toBeNull();
    fireEvent.click(toggle, { detail: 1 });
    expect(screen.getByRole("heading", { name: "Pool A" })).toBeTruthy();
  });

  it("shows progress, standings and scores while it is played", async () => {
    let event = playSampleRound(fillSample(startSample(), "pools"), "pools");
    const { rerender, container } = view({ progress: sampleProgress(event) });
    expect(card("Pools").getByText("Live")).toBeTruthy();
    expect(card("Pools").getByText("8 of 24 played")).toBeTruthy();
    expect(card("Gold bracket").getByText("Next")).toBeTruthy();

    event = finish(fillSample(finish(event, "pools"), "gold"), "gold");
    rerender(<FormatView stages={stages} entrants={16} rules={rules} days={{ count: 1, first: null }} canvas progress={sampleProgress(event)} />);
    expect(card("Gold bracket").getByText("Finished")).toBeTruthy();
    expect(card("Gold bracket").getByText("Winner").nextElementSibling!.textContent).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Expand all" }));
    expect(within(card("Pools").getAllByRole("table")[0]!).getAllByRole("rowheader")).toHaveLength(4);
    expect(card("Gold bracket").getAllByText("won")).toHaveLength(14);
    await expectAccessible(container);
  });

  it("has a way to each stage's page once it has teams, open or not", async () => {
    const onManage = vi.fn();
    view({ progress: sampleProgress(fillSample(startSample(), "pools")), onManage });
    expect(card("Pools").getByText("Pool A next")).toBeTruthy();
    await userEvent.click(card("Pools").getByRole("button", { name: "Manage" }));
    expect(onManage).toHaveBeenCalledWith("pools");
    expect(card("Gold bracket").queryByRole("button", { name: "Manage" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Expand all" }));
    expect(screen.getAllByRole("button", { name: "Manage" })).toHaveLength(3);
  });

  it("groups stages by day only when the event has more than one", () => {
    const twoDays = stages.map((s, i) => ({ ...s, day: i === 0 ? 1 : 2 }));
    view({ stages: twoDays, days: { count: 2, first: "2027-06-18" } });
    expect(screen.getByText("Fri, Jun 18 · 24 matches")).toBeTruthy();
    expect(screen.getByText("Sat, Jun 19 · 21 matches")).toBeTruthy();
    cleanup();
    view();
    expect(screen.queryByText("Day 1")).toBeNull();
  });

  it("warns about a stage nothing leads to, which can't be opened", () => {
    view({ stages: [stages[0]!, { ...stages[2]!, key: "lost", name: "Lost" }].map((s) => ({ ...s, next: [] })) });
    expect(card("Lost").getByText("No teams come here yet")).toBeTruthy();
    expect(card("Lost").queryByRole("button")).toBeNull();
  });
});

describe("the format list, on a phone", () => {
  it("has the same stages from top to bottom, each opening in place", async () => {
    const { container } = view({ canvas: false });
    expect(screen.queryByRole("group", { name: /^Format canvas/ })).toBeNull();
    expect(screen.getAllByRole("article").map((a) => a.getAttribute("aria-label"))).toEqual(["Pools", "Gold bracket", "Silver bracket"]);
    expect(screen.getByText("1st, 2nd from Pools")).toBeTruthy();
    await userEvent.click(card("Pools").getByRole("button", { name: "Show pools in Pools" }));
    expect(card("Pools").getByRole("heading", { name: "Pool D" })).toBeTruthy();
    await expectAccessible(container);
  });
});
