// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));

import PreviewPage from "../app/preview/page";
import { expectAccessible } from "./a11y";

afterEach(cleanup);
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));

describe("event editor preview", () => {
  it("runs a sample event from pools to a winner", async () => {
    const { container } = render(<PreviewPage />);
    expect(screen.queryByRole("table")).toBeNull();
    await expectAccessible(container);

    await press("Confirm teams for Pools");
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Pools" }));
    expect(screen.getAllByRole("table")).toHaveLength(4);
    expect(screen.queryByRole("button", { name: /^(Confirm|Remove)/ })).toBeNull();
    await expectAccessible(container);

    await press("Play a round of Pools");
    expect(screen.getByRole("status").textContent).toBe("Played a round of Pools");
    await press("Finish Pools");
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Pools" }));
    const gold = screen.getByRole("group", { name: "Teams for the Gold bracket" });
    expect(within(gold).getAllByRole("listitem")).toHaveLength(8);
    await expectAccessible(container);

    await press("Confirm teams for Gold bracket");
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Gold bracket" }));
    await press("Finish Gold bracket");
    expect(screen.getByRole("status").textContent).toMatch(/ won the Gold bracket$/);
    expect(screen.getByText("Winner:")).toBeTruthy();
    await expectAccessible(container);

    await press("Start again with new scores");
    expect(screen.queryByText("Winner:")).toBeNull();
    expect(screen.getByRole("button", { name: "Confirm teams for Pools" })).toBeTruthy();
  });

  it("changes the format, the teams and their seeds before it starts", async () => {
    render(<PreviewPage />);
    const teams = () => within(screen.getByRole("region", { name: "Teams" })).getAllByRole("listitem").map((li) => li.querySelector("span")!.textContent);
    await press("Move Sand Sharks up to seed 1");
    expect(teams().slice(0, 2)).toEqual(["1. Sand Sharks", "2. Net Gains"]);
    expect(screen.getByRole("status").textContent).toBe("Sand Sharks is now seed 1");

    await press("Remove Net Gains");
    expect(teams().at(-1)).toBe("16. Late Hits");
    expect(screen.getByRole("status").textContent).toBe("Net Gains removed. Late Hits moved up from the waitlist");
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Teams" }));

    await userEvent.click(screen.getByRole("radio", { name: "One bracket, then a consolation bracket" }));
    await press("Confirm teams for Open bracket");
    await press("Finish Open bracket");
    expect(within(screen.getByRole("group", { name: "Teams for the Consolation bracket" })).getAllByRole("listitem")).toHaveLength(14);
  });
});
