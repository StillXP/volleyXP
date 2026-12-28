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

describe("event editor preview", () => {
  it("runs a sample event from pools to a winner", async () => {
    const { container } = render(<PreviewPage />);
    expect(screen.queryByRole("table")).toBeNull();
    await expectAccessible(container);

    await press("Confirm teams for Pools");
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 2, name: "Pools" }));
    expect(screen.getAllByRole("table")).toHaveLength(4);
    expect(screen.queryByRole("button", { name: /^Confirm/ })).toBeNull();
    await expectAccessible(container);

    await press("Play a round of Pools");
    expect(screen.getByRole("status").textContent).toBe("Played a round of Pools");
    await press("Finish Pools");
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 2, name: "Pools" }));
    const gold = screen.getByRole("group", { name: "Teams for the Gold bracket" });
    expect(within(gold).getAllByRole("listitem")).toHaveLength(8);
    await expectAccessible(container);

    await press("Confirm teams for Gold bracket");
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 2, name: "Gold bracket" }));
    await press("Finish Gold bracket");
    expect(screen.getByRole("status").textContent).toMatch(/ won the Gold bracket$/);
    expect(screen.getByText("Winner:")).toBeTruthy();
    await expectAccessible(container);

    await press("Start again");
    expect(screen.queryByText("Winner:")).toBeNull();
    expect(screen.getAllByRole("button", { name: "Confirm teams for Pools" }).length).toBeGreaterThan(0);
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
    // Confirming from another section comes back to the stage it filled.
    await press("Registration");
    await press("Confirm teams for Open bracket");
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 2, name: "Open bracket" }));
    await press("Finish Open bracket");
    expect(within(screen.getByRole("group", { name: "Teams for the Consolation bracket" })).getAllByRole("listitem")).toHaveLength(14);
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

    // Once it has started, only changes to the templates can be undone.
    await press("Confirm teams for Pools");
    await press("Templates");
    await userEvent.click(dialog().getByRole("button", { name: /^Delete Two rounds/ }));
    await userEvent.click(dialog().getByRole("button", { name: "Done" }));
    await press("Undo");
    expect(screen.getAllByRole("table")).toHaveLength(4);
    expect((screen.getAllByRole("button", { name: "Undo" })[0] as HTMLButtonElement).disabled).toBe(true);
  });
});
