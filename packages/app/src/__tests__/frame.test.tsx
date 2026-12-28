// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), signOut: vi.fn(async () => ({})), clear: vi.fn(), pathname: "/", session: { data: null as { user: { name: string } } | null, isPending: false } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: h.push, refresh: h.refresh }), usePathname: () => h.pathname }));
vi.mock("../lib/auth-client", () => ({ authClient: { useSession: () => h.session, signOut: h.signOut } }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ clear: h.clear }) }));

import { AppHeader } from "../components/AppHeader";
import { ManageFrame } from "../components/ManageFrame";
import { expectAccessible } from "./a11y";

beforeEach(() => {
  h.pathname = "/";
  h.session = { data: null, isPending: false };
  vi.clearAllMocks();
});
afterEach(cleanup);

describe("AppHeader", () => {
  it("offers Sign in to visitors, routed by the app", async () => {
    const { container } = render(<AppHeader />);
    await userEvent.click(screen.getByRole("link", { name: "Sign in" }));
    expect(h.push).toHaveBeenCalledWith("/sign-in");
    await expectAccessible(container);
  });

  const openMenu = async () => {
    h.session.data = { user: { name: "Dana Whitfield" } };
    const view = render(<AppHeader />);
    await userEvent.click(screen.getByRole("button", { name: "Your account, Dana Whitfield" }));
    const item = (name: string) => screen.getByRole("menuitem", { name, hidden: true });
    return { ...view, item };
  };

  it("leads signed-in people to their dashboard", async () => {
    const { container, item } = await openMenu();
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
    expect(item("Your tournaments").getAttribute("href")).toBe("/dashboard");
    await userEvent.click(item("Your tournaments"));
    expect(h.push).toHaveBeenCalledWith("/dashboard");
    await expectAccessible(container);
  });

  it("switches between light and dark for Lock In and Squilp, and remembers it", async () => {
    document.documentElement.dataset.colorMode = "dark";
    const { item } = await openMenu();
    await userEvent.click(item("Use light mode"));
    expect({ ...document.documentElement.dataset }).toMatchObject({ theme: "light", colorMode: "light" });
    expect(localStorage.getItem("ds-color-mode")).toBe("light");
    expect(await screen.findByRole("menuitem", { name: "Use dark mode", hidden: true })).toBeTruthy();
  });

  it("signs out, forgets what was loaded, and goes home", async () => {
    const { item } = await openMenu();
    await userEvent.click(item("Sign out"));
    expect(h.signOut).toHaveBeenCalledOnce();
    await waitFor(() => expect(h.push).toHaveBeenCalledWith("/"));
    expect(h.clear).toHaveBeenCalledOnce();
  });

  it("shows neither until the session is known", () => {
    h.session.isPending = true;
    render(<AppHeader />);
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
  });

  it.each([["/", true], ["/event/e1", true], ["/tournament/t1", true], ["/create", false], ["/sign-in", false]])("on %s marks Tournaments as current: %s", (pathname, current) => {
    h.pathname = pathname;
    render(<AppHeader />);
    const [place] = within(screen.getByRole("navigation", { name: "Main" })).getAllByRole("link");
    expect(place!.getAttribute("aria-current")).toBe(current ? "page" : null);
  });
});

describe("ManageFrame", () => {
  const setup = () => {
    const calls = { back: vi.fn(), prizes: vi.fn(), open: vi.fn(), undo: vi.fn() };
    const view = render(
      <ManageFrame
        tournament={{ name: "Summer Sand Classic", host: "East End Volleyball" }}
        title="Coed Quads"
        overline="Summer Sand Classic"
        status={{ label: "Draft", tone: "neutral" }}
        sections={[{ key: "details", label: "Details", icon: "info", href: "/details" }, { key: "prizes", label: "Prizes", icon: "prize", href: "/prizes", onPress: calls.prizes }]}
        section="details"
        onBack={calls.back}
        actions={[{ key: "undo", label: "Undo", onPress: calls.undo, disabled: true }]}
        primaryAction={{ key: "open", label: "Open registration", onPress: calls.open }}
      >
        <h2>Details</h2>
      </ManageFrame>
    );
    return { ...calls, ...view };
  };

  it("marks the current section in the sidebar and in the phone's row", async () => {
    const { container, prizes } = setup();
    const navs = ["Coed Quads sections", "Sections"].map((name) => screen.getByRole("navigation", { name }));
    for (const nav of navs) {
      expect(within(nav).getByRole("link", { name: "Details" }).getAttribute("aria-current")).toBe("page");
      await userEvent.click(within(nav).getByRole("link", { name: "Prizes" }));
    }
    expect(prizes).toHaveBeenCalledTimes(2);
    await expectAccessible(container);
  });

  it("has its actions, and a way back", async () => {
    const { back, open } = setup();
    expect((screen.getByRole("button", { name: "Undo" }) as HTMLButtonElement).disabled).toBe(true);
    for (const button of screen.getAllByRole("button", { name: "Open registration" })) await userEvent.click(button);
    expect(open).toHaveBeenCalledTimes(2);
    await userEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(back).toHaveBeenCalledOnce();
  });
});
