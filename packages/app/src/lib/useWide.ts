import { useSyncExternalStore } from "react";

const query = "(min-width: 64rem)"; // the expanded size class, where the sidebar shows

/** Whether the screen is wide enough for the sidebar and the canvas. */
export function useWide() {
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
