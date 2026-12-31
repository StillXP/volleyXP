"use client";

import { useState } from "react";
import { Button, Combobox, Dialog, Text, TextArea, TextField } from "@squilp/react";
import { trpc } from "../../lib/trpc";
import { ownTimeZone, zoneOptions } from "../../lib/venueTime";
import styles from "./manage.module.css";

interface Venue {
  id: string;
  name: string;
  address: string | null;
  notes: string | null;
  timeZone: string | null;
}

/** The caller's venues to choose from, and not having one yet. */
export const noVenue = "none";
export const venueOptions = (venues: { id: string; name: string }[] | undefined) => [
  { value: noVenue, label: "Not decided yet" },
  ...(venues ?? []).map((v) => ({ value: v.id, label: v.name })),
];

/** Adds a venue, or edits one. It saves with its own button, as it changes every tournament held there. */
export function VenueDialog({ venue, others, onClose, onSaved }: {
  /** The venue to edit; without it, a new one. */
  venue?: Venue;
  /** The caller's other venues, whose names are taken. */
  others: { name: string }[];
  onClose: () => void;
  onSaved: (saved: { id: string; name: string }) => void;
}) {
  const [name, setName] = useState(venue?.name ?? "");
  const [address, setAddress] = useState(venue?.address ?? "");
  const [notes, setNotes] = useState(venue?.notes ?? "");
  const [timeZone, setTimeZone] = useState<string | undefined>(venue?.timeZone ?? ownTimeZone());
  const [checked, setChecked] = useState(false);
  const create = trpc.location.create.useMutation();
  const update = trpc.location.update.useMutation();
  const pending = create.isPending || update.isPending;
  const failed = create.error ?? update.error;

  const taken = others.find((v) => v.name.trim().toLowerCase() === name.trim().toLowerCase());
  const problem = !name.trim() ? "Enter a name." : taken ? `You already have ${taken.name}. Choose it from the list.` : undefined;
  const submit = async () => {
    setChecked(true);
    if (problem || !timeZone || pending) return;
    const fields = { name: name.trim(), address: address.trim(), notes: notes.trim() };
    try {
      const saved = venue
        ? await update.mutateAsync({ id: venue.id, name: fields.name, address: fields.address || null, notes: fields.notes || null, timeZone })
        : await create.mutateAsync({ name: fields.name, timeZone, ...(fields.address && { address: fields.address }), ...(fields.notes && { notes: fields.notes }) });
      onSaved(saved);
    } catch {
      // The error shows in the form.
    }
  };

  return (
    <Dialog
      title={venue ? "Edit venue" : "New venue"}
      description={venue ? "Changes show in every tournament held here." : "It’s saved for your next tournament too."}
      open
      onOpenChange={(open) => { if (!open) onClose(); }}
      actions={
        <>
          <Button variant="secondary" onPress={onClose}>Cancel</Button>
          <Button loading={pending} onPress={() => void submit()}>{venue ? "Save" : "Add venue"}</Button>
        </>
      }
    >
      <form className={styles.fields} noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <TextField label="Name" required value={name} onValueChange={setName} error={checked ? problem : undefined} />
        <TextField label="Address" value={address} onValueChange={setAddress} placeholder="Optional" />
        <Combobox label="Time zone" options={zoneOptions(timeZone)} value={timeZone} onValueChange={(next) => setTimeZone(next ?? undefined)} description="Match times show in it." error={checked && !timeZone ? "Choose a time zone." : undefined} />
        <TextArea label="Notes for visitors" value={notes} onValueChange={setNotes} placeholder="Parking, entrances, food" maxLength={1000} />
        {failed ? <Text color="danger"><span role="alert">{failed.message}</span></Text> : null}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
