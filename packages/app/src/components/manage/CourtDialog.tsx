"use client";

import { useState } from "react";
import { Button, Checkbox, Dialog, Select, Text, TextField } from "@squilp/react";
import { trpc } from "../../lib/trpc";
import { listOf, nextCourtNames, surfaces } from "../../lib/courts";
import { useManaged } from "./ManageTournament";
import styles from "./manage.module.css";

interface Court {
  id: string;
  name: string;
  surface: string | null;
}

const notSet = "none";

/** Adds numbered courts to the venue, or edits one. */
export function CourtDialog({ court, holding, onRemove, onClose }: {
  /** The court to edit; without it, the form adds courts. */
  court?: Court;
  /** Events that have started on the court, which keep it in the tournament. */
  holding: string[];
  onRemove: (court: Court) => void;
  onClose: () => void;
}) {
  const { tournament: t, save } = useManaged();
  const atVenue = [...t.courts, ...t.spareCourts];
  const [count, setCount] = useState("1");
  const [name, setName] = useState(court?.name ?? "Court");
  const [surface, setSurface] = useState((court ? court.surface : t.courts.at(-1)?.surface) ?? notSet);
  const [forEvents, setForEvents] = useState(true);
  const [checked, setChecked] = useState(false);
  const add = trpc.tournament.addCourts.useMutation();
  const update = trpc.court.update.useMutation();
  const remove = trpc.court.delete.useMutation();

  const trimmed = name.trim();
  const howMany = Number(count);
  const countOk = /^\d+$/.test(count.trim()) && howMany >= 1 && howMany <= 64;
  const taken = court && atVenue.some((c) => c.id !== court.id && c.name.toLowerCase() === trimmed.toLowerCase());
  const nameError = !trimmed ? "Enter a name." : taken ? `There’s already a ${trimmed}.` : undefined;
  const next = !court && trimmed && countOk ? nextCourtNames(atVenue.map((c) => c.name), trimmed, howMany) : [];
  const hint = next.length === 0 ? undefined : `Adds ${next.length > 3 ? `${next[0]} to ${next.at(-1)}` : listOf(next)}.`;
  const options = [{ value: notSet, label: "Not set" }, ...surfaces];
  if (surface !== notSet && !options.some((o) => o.value === surface)) options.push({ value: surface, label: surface });

  const submit = () => {
    setChecked(true);
    if (nameError || (!court && !countOk)) return;
    const to = { name: trimmed, surface: surface === notSet ? null : surface };
    if (court) {
      if (to.name !== court.name || to.surface !== court.surface) {
        void save({ what: court.name, save: () => update.mutateAsync({ id: court.id, ...to }), undo: () => update.mutateAsync({ id: court.id, name: court.name, surface: court.surface }) });
      }
    } else {
      let added: { id: string }[] = [];
      void save({
        what: "the new courts",
        save: async () => { added = await add.mutateAsync({ id: t.id, count: howMany, ...to, forEvents }); },
        undo: async () => { for (const c of added) await remove.mutateAsync({ id: c.id }); },
      });
    }
    onClose();
  };

  return (
    <Dialog
      title={court ? `Edit ${court.name}` : "Add courts"}
      open
      onOpenChange={(open) => { if (!open) onClose(); }}
      actions={
        <>
          <Button variant="secondary" onPress={onClose}>Cancel</Button>
          <Button onPress={submit}>{court ? "Save" : "Add courts"}</Button>
        </>
      }
    >
      <form className={styles.fields} noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {court ? null : <TextField label="How many" type="number" value={count} onValueChange={setCount} error={checked && !countOk ? "Enter a whole number from 1 to 64." : undefined} />}
        <TextField label={court ? "Name" : "Name before the number"} value={name} onValueChange={setName} description={hint} error={checked ? nameError : undefined} />
        <Select label="Surface" value={surface} onValueChange={setSurface} options={options} />
        {!court && t.events.length > 0 ? <Checkbox label="Use for every event that isn’t finished" checked={forEvents} onCheckedChange={setForEvents} /> : null}
        {court ? (
          <div className={styles.heading}>
            <div><Button variant="tertiary" iconStart="remove" disabled={holding.length > 0} onPress={() => onRemove(court)}>Remove from this tournament</Button></div>
            <Text color="muted" variant="body-sm">
              {holding.length > 0
                ? `${listOf(holding)} ${holding.length > 1 ? "use" : "uses"} it and ${holding.length > 1 ? "have" : "has"} started, so it can’t be removed.`
                : `It stays saved with ${t.venue?.name ?? "the venue"}. A new name shows in every tournament held there.`}
            </Text>
          </div>
        ) : null}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
