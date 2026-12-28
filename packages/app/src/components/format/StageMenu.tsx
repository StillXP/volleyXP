import { useEffect, useRef, useState } from "react";
import { Menu, type MenuProps } from "@squilp/react";
import styles from "./format.module.css";

/**
 * A menu of stages that closes at a press anywhere else. The browser closes it too, but only
 * once the press ends, and the canvas is drawn again by then, which opened it straight back up.
 */
export function StageMenu(menu: Pick<MenuProps, "label" | "trigger" | "items">) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const press = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", press, true);
    return () => window.removeEventListener("pointerdown", press, true);
  }, [open]);
  return <span ref={root} className={styles.menu}><Menu {...menu} open={open} onOpenChange={setOpen} /></span>;
}
