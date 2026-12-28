// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => {
  const state = {
    mine: null as unknown,
    mineLoading: false,
    mineOptions: undefined as undefined | { enabled?: boolean; refetchInterval?: number | false },
    calls: {} as Record<string, unknown[]>,
    signUp: vi.fn(),
    signIn: vi.fn(),
    errors: {} as Record<string, { message: string } | undefined>,
  };
  /** A mutation that records its input and succeeds at once, running onSuccess like the real one. */
  const mutationFor = (name: string) => (options?: { onSuccess?: () => unknown }) => ({
    mutate: vi.fn((input: unknown, callOptions?: { onSuccess?: () => unknown }) => {
      (state.calls[name] ??= []).push(input);
      void options?.onSuccess?.();
      void callOptions?.onSuccess?.();
    }),
    mutateAsync: async (input: unknown) => {
      (state.calls[name] ??= []).push(input);
      if (state.errors[name]) throw new Error(state.errors[name].message);
      await options?.onSuccess?.();
    },
    reset: () => {},
    isPending: false,
    error: state.errors[name] ?? null,
  });
  return Object.assign(state, { mutationFor });
});

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../lib/auth-client", () => ({ authClient: { signUp: { email: h.signUp }, signIn: { email: h.signIn } } }));
vi.mock("../lib/trpc", () => ({
  trpc: {
    registration: {
      mine: {
        useQuery: (_input: unknown, options: typeof h.mineOptions) => {
          h.mineOptions = options;
          return { data: h.mine, isLoading: h.mineLoading };
        },
      },
      register: { useMutation: h.mutationFor("register") },
      rename: { useMutation: h.mutationFor("rename") },
      withdraw: { useMutation: h.mutationFor("withdraw") },
      leave: { useMutation: h.mutationFor("leave") },
      rotateInvite: { useMutation: h.mutationFor("rotateInvite") },
    },
  },
}));

import { RegisterTeamForm } from "../components/registration/RegisterTeamForm";
import { MyTeamPanel, type MyTeam } from "../components/registration/MyTeamPanel";
import { RegistrationPanel } from "../components/registration/RegistrationPanel";
import { REGISTRATION_POLL_MS } from "../lib/pollInterval";
import { expectAccessible } from "./a11y";

const onChanged = vi.fn(async () => {});
const called = (name: string) => h.calls[name] ?? [];

const member = (id: string, name: string, role: "CAPTAIN" | "PLAYER" = "PLAYER") => ({ role, user: { id, name } });
const mineOf = (overrides: Partial<MyTeam> = {}, team: Partial<MyTeam["team"]> = {}): MyTeam => ({
  role: "CAPTAIN",
  inviteCode: "CODE-abc_123",
  team: {
    id: "tm1",
    name: "Kim",
    status: "REGISTERED",
    usesDefaultName: true,
    members: [member("u1", "Alex Kim", "CAPTAIN")],
    ...team,
  },
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.mine = null;
  h.mineLoading = false;
  h.mineOptions = undefined;
  h.calls = {};
  h.errors = {};
  h.signUp.mockResolvedValue({ error: null });
  h.signIn.mockResolvedValue({ error: null });
});

/** Opens the team's menu and picks from it. */
const manage = async (item: string) => {
  await userEvent.click(screen.getByRole("button", { name: "Manage your team" }));
  await userEvent.click(screen.getByRole("menuitem", { name: item }));
};
const offers = async () => {
  const button = screen.queryByRole("button", { name: "Manage your team" });
  if (!button) return [];
  await userEvent.click(button);
  return screen.getAllByRole("menuitem").map((x) => x.textContent);
};
afterEach(cleanup);

describe("RegisterTeamForm", () => {
  it("explains the optional name", () => {
    render(<RegisterTeamForm eventId="e1" eventName="Coed Quads" signedIn onStarting={vi.fn()} onChanged={onChanged} />);
    expect(screen.getByLabelText(/Team name \(optional\)/)).toBeTruthy();
    expect(screen.getByText(/named after your last names, like Kim\/Lopez/)).toBeTruthy();
  });

  it("doesn't send a name that is too long", async () => {
    render(<RegisterTeamForm eventId="e1" eventName="Coed Quads" signedIn onStarting={vi.fn()} onChanged={onChanged} />);
    await userEvent.type(screen.getByLabelText(/Team name/), "a".repeat(61));
    expect(screen.getByText("Use 60 characters or fewer.")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Register team" }));
    expect(called("register")).toEqual([]);
  });

  it("registers with no name when the box is blank, so the server generates one", async () => {
    render(<RegisterTeamForm eventId="e1" eventName="Coed Quads" signedIn onStarting={vi.fn()} onChanged={onChanged} />);
    await userEvent.click(screen.getByRole("button", { name: "Register team" }));
    expect(called("register")).toEqual([{ eventId: "e1" }]);
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
  });

  it("registers with the trimmed name, then clears the box", async () => {
    render(<RegisterTeamForm eventId="e1" eventName="Coed Quads" signedIn onStarting={vi.fn()} onChanged={onChanged} />);
    const input = screen.getByLabelText(/Team name/) as HTMLInputElement;
    await userEvent.type(input, "  The Spikers ");
    await userEvent.click(screen.getByRole("button", { name: "Register team" }));
    expect(called("register")).toEqual([{ eventId: "e1", name: "The Spikers" }]);
    await waitFor(() => expect(input.value).toBe(""));
  });

  it("shows why registering failed", () => {
    h.errors.register = { message: "Registration isn't open for this event" };
    render(<RegisterTeamForm eventId="e1" eventName="Coed Quads" signedIn onStarting={vi.fn()} onChanged={onChanged} />);
    expect(screen.getByRole("alert").textContent).toBe("Registration isn't open for this event");
  });

  it("has no accessibility violations, with or without an error", async () => {
    const first = render(<RegisterTeamForm eventId="e1" eventName="Coed Quads" signedIn onStarting={vi.fn()} onChanged={onChanged} />);
    await expectAccessible(first.container);
    first.unmount();
    h.errors.register = { message: "Nope" };
    const second = render(<RegisterTeamForm eventId="e1" eventName="Coed Quads" signedIn onStarting={vi.fn()} onChanged={onChanged} />);
    await expectAccessible(second.container);
  });
});

describe("MyTeamPanel", () => {
  const panel = (mine: MyTeam, props: { teamSize?: number; eventStatus?: string } = {}) =>
    render(<MyTeamPanel mine={mine} teamSize={props.teamSize ?? 2} eventStatus={props.eventStatus ?? "REGISTRATION"} onChanged={onChanged} />);

  describe("the roster", () => {
    it("shows the team, its status, who is on it, and who is captain", () => {
      panel(mineOf({}, { name: "Kim/Lopez", members: [member("u1", "Alex Kim", "CAPTAIN"), member("u2", "Sam Lopez")] }));
      expect(screen.getByRole("heading", { name: "Kim/Lopez" })).toBeTruthy();
      expect(screen.getByText("Registered")).toBeTruthy();
      const players = within(screen.getByRole("list", { name: "Players" })).getAllByRole("listitem");
      expect(players.map((p) => within(p).queryByText("Captain") !== null)).toEqual([true, false]);
      expect(within(players[1]!).getByText("Sam Lopez")).toBeTruthy();
      expect(screen.getByText("Your team is full")).toBeTruthy();
    });

    it.each([
      [2, 1, "Needs 1 more player"],
      [4, 1, "Needs 3 more players"],
      [4, 3, "Needs 1 more player"],
    ])("for a team of %i with %i player(s) says %s", (teamSize, players, message) => {
      const members = [member("u1", "Alex Kim", "CAPTAIN"), ...Array.from({ length: players - 1 }, (_, i) => member(`p${i}`, `Player ${i}`))];
      panel(mineOf({}, { members }), { teamSize });
      expect(screen.getByText(message)).toBeTruthy();
    });

    it("tells a waitlisted team it is waiting for a place", () => {
      panel(mineOf({}, { status: "WAITLISTED" }));
      expect(screen.getByText("Waitlisted")).toBeTruthy();
      expect(screen.getByText(/on the waitlist/)).toBeTruthy();
    });
  });

  describe("the invite link", () => {
    const writeText = vi.fn();
    beforeEach(() => {
      writeText.mockReset();
      Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    });

    it("shows the captain a link to share while there is room and registration is open", () => {
      panel(mineOf());
      expect(within(screen.getByRole("group", { name: "Invite link" })).getByText(/^localhost.*\/join\/CODE-abc_123$/)).toBeTruthy();
    });

    it.each([
      ["the team is full", mineOf({}, { members: [member("u1", "A", "CAPTAIN"), member("u2", "B")] }), "REGISTRATION"],
      ["registration is closed", mineOf(), "SEEDING"],
      ["the team has no code", mineOf({ inviteCode: null }), "REGISTRATION"],
    ])("is not shown when %s", (_label, mine, eventStatus) => {
      panel(mine, { eventStatus });
      expect(screen.queryByLabelText(/Invite link/)).toBeNull();
    });

    it("is not shown to a teammate, even if a code somehow reached them", () => {
      const first = panel(mineOf({ role: "PLAYER", inviteCode: null }));
      expect(screen.queryByLabelText(/Invite link/)).toBeNull();
      first.unmount();
      // The server never sends a teammate the code; the panel shouldn't rely on that.
      panel(mineOf({ role: "PLAYER", inviteCode: "LEAKED-code" }));
      expect(screen.queryByLabelText(/Invite link/)).toBeNull();
    });

    it("copies the link and says so", async () => {
      writeText.mockResolvedValue(undefined);
      panel(mineOf());
      await userEvent.click(screen.getByRole("button", { name: "Copy link" }));
      expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/\/join\/CODE-abc_123$/));
      await waitFor(() => expect(screen.getByRole("button", { name: "Link copied" })).toBeTruthy());
    });

    it("selects the link for copying by hand when the clipboard is unavailable", async () => {
      writeText.mockRejectedValue(new Error("denied"));
      panel(mineOf());
      await userEvent.click(screen.getByRole("button", { name: "Copy link" }));
      expect(screen.queryByText("Link copied")).toBeNull();
      // The whole link is selected, ready to copy by hand.
      expect(window.getSelection()!.toString()).toMatch(/^localhost.*\/join\/CODE-abc_123$/);
    });

    it("gets a new link on request", async () => {
      panel(mineOf());
      await manage("Get a new link");
      expect(called("rotateInvite")).toEqual([{ teamId: "tm1" }]);
      await waitFor(() => expect(onChanged).toHaveBeenCalled());
      expect(await screen.findByText("This is the new link. The old one no longer works.")).toBeTruthy();
    });
  });

  describe("renaming", () => {
    const box = () => screen.getByLabelText<HTMLInputElement>(/^Team name/);

    it("starts blank for a generated name, and saves the trimmed one", async () => {
      panel(mineOf());
      await manage("Rename team");
      expect(box().value).toBe("");
      await userEvent.type(box(), " Net Gains ");
      await userEvent.click(screen.getByRole("button", { name: "Save name" }));
      expect(called("rename")).toEqual([{ teamId: "tm1", name: "Net Gains" }]);
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("prefills a custom name, and goes back to the generated one when it is cleared", async () => {
      const { container } = panel(mineOf({}, { name: "Net Gains", usesDefaultName: false }));
      await manage("Rename team");
      expect(box().value).toBe("Net Gains");
      await expectAccessible(container);
      await userEvent.clear(box());
      await userEvent.click(screen.getByRole("button", { name: "Save name" }));
      expect(called("rename")).toEqual([{ teamId: "tm1" }]);
    });

    it("doesn't send a name that is too long", async () => {
      panel(mineOf());
      await manage("Rename team");
      await userEvent.type(box(), "a".repeat(61));
      await userEvent.click(screen.getByRole("button", { name: "Save name" }));
      expect(called("rename")).toEqual([]);
    });
  });

  it.each([
    ["a captain with room", mineOf(), "REGISTRATION", ["Rename team", "Get a new link", "Withdraw team"]],
    ["a captain of a full team", mineOf({}, { members: [member("u1", "A", "CAPTAIN"), member("u2", "B")] }), "REGISTRATION", ["Rename team", "Withdraw team"]],
    ["a captain once registration closes", mineOf(), "SEEDING", ["Rename team", "Withdraw team"]],
    ["a captain once the bracket exists", mineOf(), "IN_PROGRESS", []],
    ["a teammate", mineOf({ role: "PLAYER", inviteCode: null }), "REGISTRATION", ["Leave team"]],
    ["a teammate once registration closes", mineOf({ role: "PLAYER", inviteCode: null }), "SEEDING", []],
  ])("offers %s what they can do", async (_label, mine, eventStatus, expected) => {
    panel(mine, { eventStatus });
    expect(await offers()).toEqual(expected);
  });

  describe("withdrawing and leaving", () => {
    it("asks the captain before withdrawing, and Cancel backs out", async () => {
      const { container } = panel(mineOf());
      await manage("Withdraw team");
      const confirm = within(screen.getByRole("alertdialog", { name: "Withdraw Kim?" }));
      expect(confirm.getByText(/everyone on it can register again/)).toBeTruthy();
      await expectAccessible(container);
      await userEvent.click(confirm.getByRole("button", { name: "Cancel" }));
      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect(called("withdraw")).toEqual([]);

      await manage("Withdraw team");
      await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Withdraw team" }));
      expect(called("withdraw")).toEqual([{ teamId: "tm1" }]);
      await waitFor(() => expect(onChanged).toHaveBeenCalled());
    });

    it("lets a teammate leave, after asking", async () => {
      panel(mineOf({ role: "PLAYER", inviteCode: null }));
      await manage("Leave team");
      await userEvent.click(within(screen.getByRole("alertdialog", { name: "Leave Kim?" })).getByRole("button", { name: "Leave team" }));
      expect(called("leave")).toEqual([{ teamId: "tm1" }]);
    });
  });

  it("says why withdrawing failed, where it was asked", async () => {
    h.errors.withdraw = { message: "The bracket has been made" };
    panel(mineOf());
    await manage("Withdraw team");
    expect(within(screen.getByRole("alertdialog")).getByRole("alert").textContent).toBe("The bracket has been made");
  });

  it.each([
    ["a captain with room", mineOf()],
    ["a full team", mineOf({}, { members: [member("u1", "A", "CAPTAIN"), member("u2", "B")] })],
    ["a teammate", mineOf({ role: "PLAYER", inviteCode: null })],
    ["a waitlisted team", mineOf({}, { status: "WAITLISTED" })],
  ])("has no accessibility violations for %s", async (_label, mine) => {
    const { container } = panel(mine);
    await expectAccessible(container);
  });
});

describe("RegistrationPanel", () => {
  const panel = (props: { status?: string; signedIn?: boolean } = {}) =>
    render(<RegistrationPanel eventId="e1" event={{ name: "Coed Quads", status: props.status ?? "REGISTRATION", teamSize: 2 }} signedIn={props.signedIn ?? true} onChanged={onChanged} />);

  describe("signed out", () => {
    const start = async () => {
      panel({ signedIn: false });
      await userEvent.type(screen.getByLabelText(/Team name/), "Net Profit");
      await userEvent.click(screen.getByRole("button", { name: "Register team" }));
      return within(screen.getByRole("dialog", { name: "Register for Coed Quads" }));
    };

    it("registers the team once there is an account, and not before", async () => {
      const dialog = await start();
      expect(called("register")).toEqual([]);
      await userEvent.type(dialog.getByLabelText(/^First name/), "Ada");
      await userEvent.type(dialog.getByLabelText(/^Last name/), "Lovelace");
      await userEvent.type(dialog.getByLabelText(/^Email/), "ada@example.com");
      await userEvent.type(dialog.getByLabelText(/^Password/, { selector: "input" }), "long enough");
      await userEvent.click(dialog.getByRole("button", { name: "Register team" }));
      expect(h.signUp).toHaveBeenCalledWith({ email: "ada@example.com", password: "long enough", name: "Ada Lovelace", firstName: "Ada", lastName: "Lovelace" });
      expect(called("register")).toEqual([{ eventId: "e1", name: "Net Profit" }]);
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(onChanged).toHaveBeenCalled();
    });

    it("registers nothing when signing in fails, and says why", async () => {
      h.signIn.mockResolvedValue({ error: { message: "Invalid email or password" } });
      const dialog = await start();
      await userEvent.click(dialog.getByRole("link", { name: "Sign in" }));
      await userEvent.type(dialog.getByLabelText(/^Email/), "ada@example.com");
      await userEvent.type(dialog.getByLabelText(/^Password/, { selector: "input" }), "wrong");
      await userEvent.click(dialog.getByRole("button", { name: "Register team" }));
      expect((await dialog.findByRole("alert")).textContent).toBe("Invalid email or password");
      expect(called("register")).toEqual([]);
    });
  });

  it("moves the focus to the team once it appears", () => {
    const at = (mine: unknown) => {
      h.mine = mine;
      return <RegistrationPanel eventId="e1" event={{ name: "Coed Quads", status: "REGISTRATION", teamSize: 2 }} signedIn onChanged={onChanged} />;
    };
    const { rerender, container } = render(at(null));
    screen.getByRole("button", { name: "Register team" }).focus();
    rerender(at(mineOf()));
    expect(document.activeElement).toBe(container.firstElementChild);
  });

  it("offers the form to a signed-in person with no team", () => {
    panel();
    expect(screen.getByRole("button", { name: "Register team" })).toBeTruthy();
  });

  it("shows their team instead, once they have one", () => {
    h.mine = mineOf();
    panel();
    expect(screen.getByRole("region", { name: "Your team, Kim" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Register team" })).toBeNull();
  });

  it("waits while it checks whether they are on a team", () => {
    h.mineLoading = true;
    panel();
    expect(screen.getByRole("status").textContent).toBe("Checking your registration…");
    expect(screen.queryByRole("button", { name: "Register team" })).toBeNull();
  });

  it.each([
    ["DRAFT", "Registration hasn’t opened yet."],
    ["PUBLISHED", "Registration hasn’t opened yet."],
    ["SEEDING", "Registration is closed."],
  ])("says so when the event is %s", (status, message) => {
    panel({ status });
    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Register team" })).toBeNull();
  });

  it("says registration is closed to a signed-out visitor too, without asking them to sign in", () => {
    panel({ status: "SEEDING", signedIn: false });
    expect(screen.getByText("Registration is closed.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
  });

  it("still shows a team after registration closes", () => {
    h.mine = mineOf();
    panel({ status: "SEEDING" });
    expect(screen.getByRole("region", { name: "Your team, Kim" })).toBeTruthy();
  });

  it("only asks who they are when signed in, and keeps the answer fresh while registration is open", () => {
    panel({ signedIn: false });
    expect(h.mineOptions?.enabled).toBe(false);
    cleanup();
    panel();
    expect(h.mineOptions).toMatchObject({ enabled: true, refetchInterval: REGISTRATION_POLL_MS });
    cleanup();
    panel({ status: "DRAFT" });
    expect(h.mineOptions?.refetchInterval).toBe(false);
  });

  it.each([
    ["signed out", { signedIn: false }],
    ["signed in with no team", {}],
    ["closed", { status: "SEEDING" }],
  ])("has no accessibility violations when %s", async (_label, props) => {
    const { container } = panel(props);
    await expectAccessible(container);
  });
});
