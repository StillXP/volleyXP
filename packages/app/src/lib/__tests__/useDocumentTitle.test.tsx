// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { renderHook } from "@testing-library/react";
import { useDocumentTitle } from "../useDocumentTitle";

describe("useDocumentTitle", () => {
  it("adds the site name, and puts the old title back when the page goes away", () => {
    document.title = "VolleyXP";
    const { unmount } = renderHook(() => useDocumentTitle("Summer Open"));
    expect(document.title).toBe("Summer Open · VolleyXP");
    unmount();
    expect(document.title).toBe("VolleyXP");
  });

  it("follows the title as it changes", () => {
    document.title = "VolleyXP";
    const { rerender } = renderHook(({ title }) => useDocumentTitle(title), { initialProps: { title: "Loading event" } });
    expect(document.title).toBe("Loading event · VolleyXP");
    rerender({ title: "Mixed Doubles" });
    expect(document.title).toBe("Mixed Doubles · VolleyXP");
  });

  it("leaves the title alone while there is none", () => {
    document.title = "VolleyXP";
    renderHook(() => useDocumentTitle(undefined));
    expect(document.title).toBe("VolleyXP");
  });
});
