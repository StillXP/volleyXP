"use client";

import { useId, useState } from "react";
import { Button, Checkbox, Dialog, Text, TextField } from "@squilp/react";
import textStyles from "@squilp/tokens/text-styles.module.css";
import styles from "./stage.module.css";

export interface StageDetails {
  name: string;
  courtIds: string[];
}

/** A stage's name and courts, which can still change after its matches are made. */
export function StageDetailsDialog({ open, onClose, saved, eventCourts, onSave }: {
  open: boolean;
  onClose: () => void;
  saved: StageDetails;
  eventCourts: { id: string; name: string }[];
  onSave: (details: StageDetails) => void;
}) {
  const [was, setWas] = useState(open);
  const [form, setForm] = useState(saved);
  const [checked, setChecked] = useState(false);
  if (open !== was) {
    setWas(open);
    setForm(saved);
    setChecked(false);
  }
  const error = useId();
  const name = form.name.trim();
  const nameError = !name ? "Enter a name." : name.length > 60 ? "Use 60 characters or fewer." : undefined;
  const noCourt = eventCourts.length > 0 && form.courtIds.length === 0;
  const submit = () => {
    setChecked(true);
    if (nameError || noCourt) return;
    if (name !== saved.name || JSON.stringify(form.courtIds) !== JSON.stringify(saved.courtIds)) onSave({ name, courtIds: form.courtIds });
    onClose();
  };
  const all = eventCourts.map((c) => c.id);
  return (
    <Dialog
      title="Stage settings"
      description="These can change at any time. The rest of the format is fixed once a stage has its matches."
      open={open}
      onOpenChange={(next) => { if (!next) onClose(); }}
      actions={<><Button variant="secondary" onPress={onClose}>Cancel</Button><Button onPress={submit}>Save</Button></>}
    >
      <form className={styles.score} noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <TextField label="Stage name" value={form.name} onValueChange={(next) => setForm({ ...form, name: next })} error={checked ? nameError : undefined} />
        {eventCourts.length > 0 ? (
          <fieldset className={styles.team} aria-describedby={noCourt ? error : undefined}>
            <legend className={textStyles["label-lg"]}>Courts</legend>
            <Checkbox label="All of this event’s courts" checked={form.courtIds.length === all.length} indeterminate={form.courtIds.length > 0 && form.courtIds.length < all.length} onCheckedChange={(on) => setForm({ ...form, courtIds: on ? all : [] })} />
            <div className={styles.courts}>
              {eventCourts.map((c) => (
                <Checkbox key={c.id} label={c.name} checked={form.courtIds.includes(c.id)} onCheckedChange={(on) => setForm({ ...form, courtIds: all.filter((id) => (id === c.id ? on : form.courtIds.includes(id))) })} />
              ))}
            </div>
            <div id={error} aria-live="polite">{noCourt ? <Text color="danger" variant="body-sm">Select at least one court.</Text> : null}</div>
          </fieldset>
        ) : null}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
