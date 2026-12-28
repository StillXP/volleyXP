import { useCallback, useRef, useState } from "react";

export interface Edit {
  /** What changed, for Undo to say: "the name". */
  what: string;
  save: () => Promise<unknown>;
  /** Puts back what was there before. Without it the edit can't be undone. */
  undo?: () => Promise<unknown>;
  /** What to say once it's saved, instead of "Saved". */
  said?: string;
}

export type SaveState = "idle" | "saving" | "saved" | "failed";

/**
 * Saves each edit as it is made, one at a time and in order, and keeps them so they can be
 * undone, latest first. An edit that fails to save isn't kept. `settled` runs after each
 * one, saved or not, to read the page's data again.
 */
export function useSavedEdits(settled: () => Promise<unknown>) {
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const done = useRef<Edit[]>([]);
  const waiting = useRef(0);
  const [canUndo, setCanUndo] = useState(false);
  const [state, setState] = useState<SaveState>("idle");
  const [message, setMessage] = useState("");
  const settledRef = useRef(settled);
  settledRef.current = settled;

  const run = useCallback((work: () => Promise<unknown>, after: () => void, said: string) => {
    waiting.current += 1;
    setState("saving");
    setMessage("Saving…");
    const next = line.current.then(async () => {
      let failure: unknown;
      try {
        await work();
        after();
      } catch (error) {
        failure = error ?? new Error();
      }
      setCanUndo(done.current.length > 0);
      try {
        await settledRef.current();
      } catch {
        // The change was saved all the same; the page reads it again later.
      }
      waiting.current -= 1;
      if (failure) {
        setState("failed");
        setMessage(`That wasn't saved. ${failure instanceof Error && failure.message ? failure.message : "Check your connection and try again."}`);
      } else if (waiting.current === 0) {
        setState("saved");
        setMessage(said);
      }
      return !failure;
    });
    line.current = next.catch(() => {});
    return next;
  }, []);

  /** Resolves to whether it was saved. */
  const save = useCallback((edit: Edit) => run(edit.save, () => { if (edit.undo) done.current.push(edit); }, edit.said ?? "Saved"), [run]);

  /** Says something that isn't about saving, such as why a change can't be made. */
  const say = useCallback((text: string) => {
    setState((now) => (now === "saving" ? now : "idle"));
    setMessage(text);
  }, []);

  const undo = useCallback(() => {
    // Read when its turn comes, so an edit still being saved is the one undone.
    let edit: Edit | undefined;
    return run(
      async () => {
        edit = done.current.at(-1);
        await edit?.undo?.();
      },
      () => {
        if (edit) done.current.pop();
        setMessage("");
      },
      "Undone"
    );
  }, [run]);

  return { save, undo, say, canUndo, state, message };
}
