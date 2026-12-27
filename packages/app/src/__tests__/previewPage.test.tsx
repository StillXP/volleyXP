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
    expect(screen.getAllByRole("table")).toHaveLength(4);
    expect(screen.queryByRole("button", { name: /^Confirm/ })).toBeNull();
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
    expect(screen.getByRole("button", { name: "Finish Pools" })).toBeTruthy();
  });
});
