import { useSyncExternalStore } from "react";

/** Whether the screen is at least this wide: by default, enough for the sidebar and the canvas. */
export function useWide(from = "64rem") {
  const query = `(min-width: ${from})`;
  return useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", changed);
      return () => media.removeEventListener("change", changed);
    },
    () => window.matchMedia(query).matches,
    () => true
  );
}
