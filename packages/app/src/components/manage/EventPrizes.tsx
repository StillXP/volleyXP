"use client";

import { useRef } from "react";
import { Button, Divider, Heading, IconButton, Select, Text, TextField } from "@squilp/react";
import textStyles from "@squilp/tokens/text-styles.module.css";
import { ordinal } from "@volleyxp/core";
import { trpc } from "../../lib/trpc";
import type { Payout } from "../../lib/payouts";
import { useSavedRows } from "../../lib/useSavedRows";
import { useManagedEvent } from "./ManageEvent";
import styles from "./manage.module.css";
import own from "./event.module.css";

interface Prize {
  place: number;
  type: "cash" | "item";
  amount: string;
  item: string;
  label: string;
}

const blank: Prize = { place: 1, type: "cash", amount: "", item: "", label: "" };
const mostPlaces = 64;

const dollars = (typed: string) => {
  const digits = typed.replace(/[\s,$]/g, "");
  return /^\d{1,7}$/.test(digits) && Number(digits) > 0 ? Number(digits) : null;
};
const toRow = (p: Payout): Prize => ({ place: p.place, type: p.item === undefined ? "cash" : "item", amount: p.amount ? String(p.amount) : "", item: p.item ?? "", label: p.label ?? "" });
const complete = ({ place, type, amount, item, label }: Prize): Payout | null => {
  const named = label.trim() ? { label: label.trim() } : {};
  if (type === "item") return item.trim() ? { place, item: item.trim(), ...named } : null;
  const cash = dollars(amount);
  return cash ? { place, amount: cash, ...named } : null;
};
const total = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/** What each place wins: cash, or something else such as medals. */
export function EventPrizes() {
  const { event: e, save, state } = useManagedEvent();
  const update = trpc.event.update.useMutation();
  const { rows, change, commit, add: addRow, remove: removeRow } = useSavedRows<Payout, Prize>({
    saved: e.payouts, toRow, complete, blank, order: (a, b) => a.place - b.place, save, state, what: "the prizes",
    send: (payouts) => update.mutateAsync({ id: e.id, payouts }),
  });
  const list = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLDivElement>(null);
  const places = Math.min(e.entryCap ?? mostPlaces, mostPlaces);
  const used = new Set(rows.map((r) => r.place));
  const free = Array.from({ length: places }, (_, i) => i + 1).find((p) => !used.has(p));

  const add = () => {
    addRow({ place: free! });
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>('[role="group"]:last-of-type input')?.focus());
  };
  const remove = (key: number, index: number) => {
    removeRow(key);
    requestAnimationFrame(() => {
      const buttons = list.current?.querySelectorAll<HTMLElement>("[data-remove] button");
      (buttons?.[Math.min(index, buttons.length - 1)] ?? addButton.current?.querySelector<HTMLElement>("button"))?.focus();
    });
  };

  const cash = rows.filter((r) => r.type === "cash");
  return (
    <div className={styles.wide}>
      <div className={styles.heading}>
        <Heading level={2} size="sm">Prizes</Heading>
        <Text color="muted" variant="body-sm">Cash is in whole US dollars. If teams tie for a place, each one wins the full prize.</Text>
      </div>
      {rows.length === 0 ? <Text color="muted">No prizes yet. They’re optional, and can be cash or something else, such as medals.</Text> : null}
      <div ref={list} className={styles.fields}>
        {rows.map((row, i) => (
          <div key={row.key} role="group" aria-label={`${ordinal(row.place)} place`} className={own.prize}>
            <Select label="Place" value={String(row.place)} onValueChange={(place) => commit(row.key, { place: Number(place) })}
              options={Array.from({ length: Math.max(places, row.place) }, (_, p) => ({ value: String(p + 1), label: ordinal(p + 1), disabled: p + 1 !== row.place && used.has(p + 1) }))} />
            <Select label="Type" value={row.type} onValueChange={(type) => commit(row.key, { type: type as Prize["type"] })} options={[{ value: "cash", label: "Cash" }, { value: "item", label: "Prize" }]} />
            {row.type === "cash" ? (
              <TextField label="Amount" prefix="$" value={row.amount} onValueChange={(amount) => change(row.key, { amount })} onBlur={() => commit(row.key, {}, "amount")}
                error={row.left.amount && !dollars(row.amount) ? "Enter a whole number of dollars." : undefined} />
            ) : (
              <TextField label="Prize" placeholder="Medals, trophy" value={row.item} onValueChange={(item) => change(row.key, { item })} onBlur={() => commit(row.key, {}, "item")}
                error={row.left.item && !row.item.trim() ? "Say what the prize is." : undefined} />
            )}
            <TextField label="Name" placeholder="Optional" value={row.label} onValueChange={(label) => change(row.key, { label: label.slice(0, 40) })} onBlur={() => commit(row.key, {}, "label")} />
            <div className={own.removePrize} data-remove><IconButton icon="remove" label={`Remove the ${ordinal(row.place)} place prize`} onPress={() => remove(row.key, i)} /></div>
          </div>
        ))}
      </div>
      {rows.some((r) => !complete(r)) ? <Text color="muted" variant="body-sm">A prize is saved once it says what the place wins.</Text> : null}
      <div ref={addButton}><Button variant="secondary" iconStart="add" disabled={free === undefined} onPress={add}>Add prize</Button></div>
      {cash.length > 0 ? (
        <>
          <Divider />
          <div className={styles.titleRow}>
            <Text color="muted" variant="body-sm">Cash total without ties</Text>
            <span className={textStyles["label-lg"]}>{total.format(cash.reduce((sum, r) => sum + (dollars(r.amount) ?? 0), 0))}</span>
          </div>
        </>
      ) : null}
    </div>
  );
}
