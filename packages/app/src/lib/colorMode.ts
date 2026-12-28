import { useSyncExternalStore } from "react";

export type ColorMode = "light" | "dark";

// layout.tsx sets the mode on the root element before the first paint, from what is
// saved here or else from the device.
const subscribe = (changed: () => void) => {
  const watcher = new MutationObserver(changed);
  watcher.observe(document.documentElement, { attributeFilter: ["data-color-mode"] });
  return () => watcher.disconnect();
};
const read = (): ColorMode => (document.documentElement.dataset.colorMode === "dark" ? "dark" : "light");

/** The mode showing now. */
export const useColorMode = () => useSyncExternalStore(subscribe, read, () => "light" as const);

/** Switches the whole site, and remembers it on this device. */
export function setColorMode(mode: ColorMode) {
  // Lock In's pages read data-theme, and Squilp's data-color-mode.
  document.documentElement.dataset.theme = mode;
  document.documentElement.dataset.colorMode = mode;
  try {
    localStorage.setItem("ds-color-mode", mode);
  } catch {
    // Storage can be turned off. The mode then lasts until the page is loaded again.
  }
}
