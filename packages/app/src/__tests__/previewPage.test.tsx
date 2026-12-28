// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: h.push }) }));

import PreviewPage from "../app/preview/page";
import { expectAccessible } from "./a11y";

afterEach(cleanup);
// Styles aren't loaded here, so the wide and phone versions of the frame's buttons both show.
const press = (name: string) => userEvent.click(screen.getAllByRole("button", { name })[0]!);

const focused = () => document.activeElement?.textContent;

describe("event editor preview", () => {
  it("runs a sample event from pools to a winner", async () => {
    const { container } = render(<PreviewPage />);
    expect(screen.queryByRole("table")).toBeNull();
    await expectAccessible(container);

    await press("Start event");
    expect(focused()).toBe("Pools");
    expect(within(screen.getByRole("region", { name: "Teams" })).getAllByRole("listitem")).toHaveLength(16);
    await expectAccessible(container);
    await press("Confirm 16 teams");
    expect(focused()).toBe("Pools");
    expect(screen.getAllByRole("table")).toHaveLength(4);
    await expectAccessible(container);

    await press("Play a round");
    expect(screen.getAllByRole("status")[0]!.textContent).toBe("Played a round of Pools");
    await press("Play to the end");
    await userEvent.click(screen.getAllByRole("link", { name: "Gold bracket" })[0]!);
    expect(focused()).toBe("Gold bracket");
    expect(within(screen.getByRole("region", { name: "Teams moving on" })).getAllByRole("listitem")).toHaveLength(8);
    await expectAccessible(container);

    await press("Confirm 8 teams");
    await press("Play to the end");
    expect(screen.getAllByRole("status")[0]!.textContent).toMatch(/ won the Gold bracket$/);
    expect(within(screen.getByRole("region", { name: "Final places" })).getByText("Runner-up")).toBeTruthy();
    await expectAccessible(container);

    await press("Start again");
    expect(screen.queryByRole("region", { name: "Final places" })).toBeNull();
    expect(screen.getByText("Its teams are known once Pools finishes.")).toBeTruthy();
    await press("Undo");
    expect(screen.getByRole("region", { name: "Final places" })).toBeTruthy();
  });

  it("enters, corrects and clears one match's score", async () => {
    const { container } = render(<PreviewPage />);
    await press("Start event");
    await press("Confirm 16 teams");
    const next = () => within(screen.getByRole("region", { name: /^(Now|Next)/ }));
    const dialog = () => within(screen.getByRole("dialog", { name: "Pool A" }));
    const type = async (team: number, set: number, value: string) => {
      const field = within(dialog().getAllByRole("group")[team]!).getByLabelText(`Set ${set}`);
      await userEvent.clear(field);
      await userEvent.type(field, value);
    };
    await userEvent.click(next().getByRole("button", { name: "Enter score" }));
    expect(dialog().getByText("No score yet.")).toBeTruthy();
    expect(document.activeElement).toBe(dialog().getAllByLabelText("Set 1")[0]);
    await expectAccessible(container);
    await type(0, 1, "21");
    await userEvent.click(dialog().getByRole("button", { name: "Save score" }));
    expect(dialog().getByRole("alert").textContent).toBe("Set 1 needs a score for both teams.");
    await type(1, 1, "15");
    expect(dialog().getByText("Set 2 is still to finish.")).toBeTruthy();
    await userEvent.click(dialog().getByRole("button", { name: "Save score" }));
    expect(screen.getByRole("region", { name: "Now and next" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Clear teams" })).toBeNull();

    await userEvent.click(next().getByRole("button", { name: "Update score" }));
    await userEvent.click(dialog().getByRole("button", { name: "Clear score" }));
    expect(screen.getAllByRole("status")[0]!.textContent).toBe("Score cleared. Undo brings it back.");
    expect(screen.getByRole("region", { name: "Next" })).toBeTruthy();
    await press("Undo");
    expect(next().getByRole("button", { name: "Update score" })).toBeTruthy();
  });

  it("renames a stage once it is being played, and keeps focus on the dropdown", async () => {
    render(<PreviewPage />);
    await press("Start event");
    await press("Confirm 16 teams");
    await press("Settings");
    const dialog = within(screen.getByRole("dialog", { name: "Stage settings" }));
    const name = dialog.getByLabelText("Stage name");
    await userEvent.clear(name);
    await userEvent.type(name, "Power pools");
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("heading", { level: 2, name: "Power pools" })).toBeTruthy();
    expect(screen.getAllByRole("table")).toHaveLength(4);
    await press("Clear teams");
    expect(screen.queryByRole("table")).toBeNull();
    expect(focused()).toBe("Power pools");
    await press("Back to format");
    expect(focused()).toBe("Format");
  });

  it("changes the teams, their seeds and the format before it starts", async () => {
    const { container } = render(<PreviewPage />);
    const teams = () => within(screen.getByRole("region", { name: "Teams" })).getAllByRole("listitem").map((li) => li.querySelector("span")!.textContent);
    await press("Registration");
    await press("Move Sand Sharks up to seed 1");
    expect(teams().slice(0, 2)).toEqual(["1. Sand Sharks", "2. Net Gains"]);
    expect(screen.getByRole("status").textContent).toBe("Sand Sharks is now seed 1");
    await expectAccessible(container);

    await press("Remove Net Gains");
    expect(teams().at(-1)).toBe("16. Late Hits");
    expect(screen.getByRole("status").textContent).toBe("Net Gains removed. Late Hits moved up from the waitlist");
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Teams" }));

    await press("Format");
    await userEvent.click(screen.getByRole("radio", { name: "One bracket, then a consolation bracket" }));
    // Starting from another section goes to the first stage.
    await press("Registration");
    await press("Start event");
    expect(focused()).toBe("Open bracket");
    await press("Confirm 16 teams");
    await press("Play to the end");
    await userEvent.click(screen.getByRole("link", { name: "Consolation bracket" }));
    expect(within(screen.getByRole("region", { name: "Teams moving on" })).getAllByRole("listitem")).toHaveLength(14);
    await press("Registration");
    expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull();
  });

  it("saves the format as a template and applies one, and Undo takes each back", async () => {
    render(<PreviewPage />);
    const stages = () => screen.getAllByRole("article").map((a) => a.getAttribute("aria-label"));
    const dialog = () => within(screen.getByRole("dialog", { name: "Format templates" }));
    await press("Templates");
    await userEvent.click(dialog().getByRole("button", { name: "Save" }));
    expect(await dialog().findByRole("group", { name: "Coed Quads" })).toBeTruthy();
    await userEvent.click(within(dialog().getByRole("group", { name: "Two rounds of pools, then a bracket" })).getByRole("button", { name: "Apply" }));
    expect(stages()).toEqual(["Morning pools", "Afternoon pools", "Championship"]);
    expect(screen.getByRole("status").textContent).toBe("Two rounds of pools, then a bracket applied. Undo brings back the old format.");
    await press("Undo");
    expect(stages()).toEqual(["Pools", "Gold bracket", "Silver bracket"]);
    await press("Undo");
    await press("Templates");
    expect(dialog().queryByRole("group", { name: "Coed Quads" })).toBeNull();
    await userEvent.click(dialog().getByRole("button", { name: "Done" }));
  });
});
