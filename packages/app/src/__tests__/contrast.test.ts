import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

// jsdom can't judge color contrast, so check it from the tokens. Squilp checks its own
// pairs; this covers the text colors this app puts on each surface.
const css = readFileSync(createRequire(import.meta.url).resolve("@squilp/tokens/tokens.css"), "utf8");
const colorsOf = (mode: string) => {
  const start = css.indexOf(`[data-color-mode='${mode}'] {`);
  return Object.fromEntries([...css.slice(start, css.indexOf("\n}", start)).matchAll(/--squilp-color-([\w-]+): (#[0-9a-f]{6})/g)].map((m) => [m[1]!, m[2]!]));
};

/** WCAG 2.2's relative luminance. */
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: string, b: string) => {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light! + 0.05) / (dark! + 0.05);
};

describe.each(["light", "dark"])("text contrast in %s mode", (mode) => {
  const colors = colorsOf(mode);
  describe.each(["page", "raised", "overlay", "modal"])("on background-%s", (surface) => {
    it.each(["default", "muted", "accent", "danger"])("text-%s meets WCAG AA (4.5:1)", (text) => {
      expect(ratio(colors[`text-${text}`]!, colors[`background-${surface}`]!)).toBeGreaterThanOrEqual(4.5);
    });
  });
});
