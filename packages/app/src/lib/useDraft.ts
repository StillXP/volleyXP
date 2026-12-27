import { useState } from "react";

/**
 * What is being typed. It follows the saved value when that changes, such as after Undo,
 * but never over typing that hasn't been saved yet.
 */
export function useDraft(saved: string) {
  const [draft, setDraft] = useState(saved);
  const [from, setFrom] = useState(saved);
  if (from !== saved) {
    setFrom(saved);
    if (draft === from || draft.trim() === saved) setDraft(saved);
  }
  return [draft, setDraft] as const;
}
