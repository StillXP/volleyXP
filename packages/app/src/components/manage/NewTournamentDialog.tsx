"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Dialog, Select, Text } from "@squilp/react";
import { trpc } from "../../lib/trpc";
import styles from "./manage.module.css";
import { basicsInput, basicsReady, blankBasics, TournamentBasicsFields } from "./tournamentBasics";
import { noVenue, venueOptions } from "./VenueDialog";

const blank = { ...blankBasics, venue: noVenue };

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

  const submit = async () => {
    setChecked(true);
    if (!basicsReady(form) || create.isPending) return;
    try {
      const { id } = await create.mutateAsync({
        ...basicsInput(form),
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
        <TournamentBasicsFields value={form} onChange={set} checked={checked} />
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
