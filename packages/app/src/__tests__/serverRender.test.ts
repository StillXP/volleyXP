// @vitest-environment node
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import { FormattedText } from "@volleyxp/react";

// Pages are drawn on the server first, where there is no document. A browser-only package
// bundled into @volleyxp/react would fail there, and the page would answer with an error.
it("draws formatted text without a browser", () => {
  expect(renderToString(createElement(FormattedText, null, "Fish &amp; chips"))).toContain("Fish &amp; chips");
});
