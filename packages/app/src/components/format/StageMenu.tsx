import { useEffect, useRef, useState } from "react";
import { Menu, type MenuProps } from "@squilp/react";
import styles from "./format.module.css";

type Props = Pick<MenuProps, "label" | "trigger" | "items"> & { open?: boolean; onOpenChange?: (open: boolean) => void };

/**
 * A menu of stages that closes at a press anywhere else. The browser closes it too, but only
 * once the press ends, and the canvas is drawn again by then, which opened it straight back up.
 */
export function StageMenu({ open, onOpenChange, ...menu }: Props) {
  const [own, setOwn] = useState(false);
  const [shown, change] = [open ?? own, onOpenChange ?? setOwn];
  const root = useRef<HTMLSpanElement>(null);
  const latest = useRef(change);
  latest.current = change;
  useEffect(() => {
    if (!shown) return;
    const press = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) latest.current(false);
    };
    window.addEventListener("pointerdown", press, true);
    return () => window.removeEventListener("pointerdown", press, true);
  }, [shown]);
  return <span ref={root} className={styles.menu}><Menu {...menu} open={shown} onOpenChange={change} /></span>;
}
