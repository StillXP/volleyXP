// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), signUp: vi.fn(), signIn: vi.fn(), create: vi.fn(), onOpenChange: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: h.push, refresh: h.refresh }) }));
vi.mock("../lib/auth-client", () => ({ authClient: { signUp: { email: h.signUp }, signIn: { email: h.signIn } } }));
vi.mock("../lib/trpc", () => ({ trpc: { tournament: { create: { useMutation: () => ({ mutateAsync: h.create }) } } } }));

import { StartTournamentDialog } from "../components/StartTournamentDialog";
import { expectAccessible } from "./a11y";

beforeEach(() => {
  vi.resetAllMocks();
  h.signUp.mockResolvedValue({ error: null });
  h.signIn.mockResolvedValue({ error: null });
  h.create.mockResolvedValue({ id: "t9" });
});
afterEach(cleanup);

const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
const field = (name: RegExp) => screen.getByLabelText<HTMLInputElement>(name, { selector: "input" });
const start = () => render(<StartTournamentDialog open onOpenChange={h.onOpenChange} />);

/** Through the first step, to the account. */
const named = async () => {
  const view = start();
  await userEvent.type(field(/^Name/), " Fall Classic ");
  await userEvent.type(field(/^First day/), "10/1/2027");
  await press("Continue");
  return view;
};
const fillAccount = async () => {
  await userEvent.type(field(/^First name/), "Ada");
  await userEvent.type(field(/^Last name/), "Lovelace");
  await userEvent.type(field(/^Email/), "ada@example.com");
  await userEvent.type(field(/^Password/), "long enough");
};

describe("starting a tournament without an account", () => {
  it("asks for the tournament, then the account, then opens its events", async () => {
    const { container } = await named();
    expect(screen.getByRole("dialog", { name: "Save Fall Classic" })).toBeTruthy();
    expect(document.activeElement).toBe(field(/^First name/));
    // Nothing is stored for someone who leaves here.
    expect(h.create).not.toHaveBeenCalled();
    await expectAccessible(container);
    await fillAccount();
    await press("Create account and save");
    expect(h.signUp).toHaveBeenCalledWith({ email: "ada@example.com", password: "long enough", name: "Ada Lovelace", firstName: "Ada", lastName: "Lovelace" });
    expect(h.create).toHaveBeenCalledWith({ name: "Fall Classic", startDate: "2027-10-01", endDate: "2027-10-01" });
    expect(h.signUp.mock.invocationCallOrder[0]!).toBeLessThan(h.create.mock.invocationCallOrder[0]!);
    await waitFor(() => expect(h.push).toHaveBeenCalledWith("/tournament/t9/manage/events"));
  });

  it("says what is missing in each step", async () => {
    const { container } = start();
    await press("Continue");
    expect(screen.getByText("Enter a name.")).toBeTruthy();
    await userEvent.type(field(/^Name/), "Fall Classic");
    await press("Continue");
    expect(screen.queryByText("Enter your email.")).toBeNull();
    await userEvent.type(field(/^Password/), "short");
    await press("Create account and save");
    for (const text of ["Enter your first name.", "Enter your last name.", "Enter your email.", "Use at least 8 characters."]) expect(screen.getByText(text)).toBeTruthy();
    await expectAccessible(container);
    expect(h.signUp).not.toHaveBeenCalled();
  });

  it("keeps what was entered when going back, and when signing in instead", async () => {
    const { container } = await named();
    await press("Back");
    expect(field(/^Name/).value).toBe(" Fall Classic ");
    await press("Continue");
    await userEvent.click(screen.getByRole("link", { name: "Sign in" }));
    expect(screen.queryByLabelText(/^First name/)).toBeNull();
    await expectAccessible(container);
    await userEvent.type(field(/^Email/), "ada@example.com");
    await userEvent.type(field(/^Password/), "secret{Enter}");
    expect(h.signIn).toHaveBeenCalledWith({ email: "ada@example.com", password: "secret" });
    expect(h.signUp).not.toHaveBeenCalled();
    await waitFor(() => expect(h.create).toHaveBeenCalledWith({ name: "Fall Classic", startDate: "2027-10-01", endDate: "2027-10-01" }));
  });

  it("creates nothing when the account is refused, and says why", async () => {
    h.signUp.mockResolvedValue({ error: { message: "User already exists." } });
    await named();
    await fillAccount();
    await press("Create account and save");
    expect((await screen.findByRole("alert")).textContent).toBe("User already exists.");
    expect(h.create).not.toHaveBeenCalled();
    expect(field(/^Email/).value).toBe("ada@example.com");
  });

  it("tries the tournament again without making a second account", async () => {
    h.create.mockRejectedValueOnce(new Error("Something went wrong."));
    await named();
    await fillAccount();
    await press("Create account and save");
    expect((await screen.findByRole("alert")).textContent).toBe("Something went wrong.");
    await press("Create tournament");
    await waitFor(() => expect(h.push).toHaveBeenCalledWith("/tournament/t9/manage/events"));
    expect(h.signUp).toHaveBeenCalledTimes(1);
  });

  it("forgets everything when closed", async () => {
    const { rerender } = await named();
    await userEvent.type(field(/^Password/), "long enough");
    await press("Back");
    await press("Cancel");
    expect(h.onOpenChange).toHaveBeenCalledWith(false);
    rerender(<StartTournamentDialog open={false} onOpenChange={h.onOpenChange} />);
    rerender(<StartTournamentDialog open onOpenChange={h.onOpenChange} />);
    expect(field(/^Name/).value).toBe("");
  });
});
