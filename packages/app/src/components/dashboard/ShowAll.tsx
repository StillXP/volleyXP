"use client";

import { useState } from "react";
import { Button, Card, List, type ListProps } from "@squilp/react";
import styles from "./Dashboard.module.css";

/** A card of rows that shows the first few, and the rest when asked. */
export function ShowAll({ label, items, first, what }: { label: string; items: ListProps["items"]; first: number; what: string }) {
  const [all, setAll] = useState(false);
  return (
    <div className={styles.section}>
      <Card><List label={label} items={all ? items : items.slice(0, first)} /></Card>
      {items.length > first ? (
        <div><Button variant="secondary" size="sm" onPress={() => setAll(!all)}>{all ? `Show fewer ${what}` : `Show all ${items.length} ${what}`}</Button></div>
      ) : null}
    </div>
  );
}
