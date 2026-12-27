import { useEffect, useRef, useState } from "react";
import type { Edit, SaveState } from "./useSavedEdits";

export type Row<R> = R & {
  key: number;
  /** Fields people have left, whose mistakes show. */
  left: Partial<Record<keyof R, boolean>>;
};

/**
 * A list edited in place, such as streams or prizes. A row is saved once it is complete,
 * and rows that aren't stay on the page. A saved row with a new mistake in it keeps what
 * was saved until it is fixed. When the server has a list this page didn't send, such as
 * after Undo, the page follows it.
 */
export function useSavedRows<T, R extends object>({ saved, toRow, complete, blank, order, send, save, state, what }: {
  saved: T[];
  toRow: (item: T) => R;
  /** What a row would save, or null while something is missing. */
  complete: (row: R) => T | null;
  blank: R;
  /** How the server orders the list, when it isn't the order sent. */
  order?: (a: T, b: T) => number;
  send: (list: T[]) => Promise<unknown>;
  save: (edit: Edit) => Promise<boolean>;
  state: SaveState;
  what: string;
}) {
  const nextKey = useRef(0);
  const keyed = (row: R): Row<R> => ({ ...row, key: nextKey.current++, left: {} });
  const [rows, setRows] = useState<Row<R>[]>(() => saved.map((item) => keyed(toRow(item))));
  const listOf = (from: R[]) => {
    const list = from.flatMap((r) => complete(r) ?? []);
    return order ? list.sort(order) : list;
  };
  const untouched = (row: R) => (Object.keys(blank) as (keyof R)[]).every((field) => row[field] === blank[field]);

  const json = JSON.stringify(saved);
  const last = useRef(saved);
  useEffect(() => {
    if (state === "saving") return;
    // Compared with what was sent, not with the rows, which may have newer typing in them.
    if (JSON.stringify(last.current) === json) return;
    const list = JSON.parse(json) as T[];
    last.current = list;
    // After a failed save the rows stay, so leaving a field tries again.
    if (state !== "failed") setRows((now) => [...list.map((item) => keyed(toRow(item))), ...now.filter(untouched)]);
    // The functions are rebuilt on every draw but always do the same.
  }, [json, state]);

  const store = (next: R[]) => {
    const list = listOf(next);
    const before = last.current;
    if (JSON.stringify(list) === JSON.stringify(before)) return;
    last.current = list;
    void save({ what, save: () => send(list), undo: () => send(before) });
  };
  /** Changes a row on the page only, as while typing. */
  const change = (key: number, to: Partial<R>) => {
    const next = rows.map((r) => (r.key === key ? { ...r, ...to } : r));
    setRows(next);
    return next;
  };
  /** Changes a row and saves it, if it is complete. */
  const commit = (key: number, to: Partial<R>, field?: keyof R) => {
    const next = rows.map((r) => (r.key === key ? { ...r, ...to, left: field ? { ...r.left, [field]: true } : r.left } : r));
    setRows(next);
    if (complete(next.find((r) => r.key === key)!)) store(next);
  };
  const add = (start?: Partial<R>) => setRows([...rows, keyed({ ...blank, ...start })]);
  const remove = (key: number) => {
    const next = rows.filter((r) => r.key !== key);
    setRows(next);
    store(next);
  };
  return { rows, change, commit, add, remove };
}
