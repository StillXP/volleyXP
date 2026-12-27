"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, DatePicker, Dialog, Select, Text, TextField } from "@squilp/react";
import { trpc } from "../../lib/trpc";
import styles from "./manage.module.css";
import { noVenue, venueOptions } from "./VenueDialog";

const blank = { name: "", first: "", last: "", venue: noVenue };

/** The short form that starts a tournament. Everything in it can change later. */
export function NewTournamentDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const [form, setForm] = useState(blank);
  const [checked, setChecked] = useState(false);
  const venues = trpc.location.listMine.useQuery(undefined, { enabled: open });
  const create = trpc.tournament.create.useMutation();
  const set = (change: Partial<typeof blank>) => setForm((old) => ({ ...old, ...change }));
  const close = () => {
    onOpenChange(false);
    setForm(blank);
    setChecked(false);
    create.reset();
  };

  const nameError = checked && !form.name.trim() ? "Enter a name." : undefined;
  const lastError = form.first && form.last && form.last < form.first ? "Choose a day on or after the first day." : checked && form.last && !form.first ? "Choose the first day too." : undefined;
  const submit = async () => {
    setChecked(true);
    if (!form.name.trim() || create.isPending || (form.last && (!form.first || form.last < form.first))) return;
    try {
      const { id } = await create.mutateAsync({
        name: form.name.trim(),
        ...(form.first && { startDate: form.first, endDate: form.last || form.first }),
        ...(form.venue !== noVenue && { locationId: form.venue }),
      });
      close();
      router.push(`/tournament/${id}/manage/events`);
    } catch {
      // create.error says why, in the form.
    }
  };

  const venue = venues.data?.find((v) => v.id === form.venue);
  return (
    <Dialog
      title="New tournament"
      description="You can change all of this later."
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      actions={
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button loading={create.isPending} onPress={() => void submit()}>Create tournament</Button>
        </>
      }
    >
      <form className={styles.fields} noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <TextField label="Name" required value={form.name} onValueChange={(name) => set({ name })} error={nameError} />
        <div className={styles.pair}>
          <DatePicker label="First day" value={form.first} onValueChange={(first) => set({ first })} />
          <DatePicker label="Last day" value={form.last} onValueChange={(last) => set({ last })} error={lastError} />
        </div>
        <Select
          label="Venue"
          value={form.venue}
          onValueChange={(next) => set({ venue: next })}
          options={venueOptions(venues.data)}
          description={venue ? [venue.address, `${venue.courts.length} ${venue.courts.length === 1 ? "court" : "courts"}`].filter(Boolean).join(" · ") : undefined}
        />
        {create.error ? <Text color="danger"><span role="alert">{create.error.message}</span></Text> : null}
        {/* Enter in a field creates it, as the button below does. */}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
