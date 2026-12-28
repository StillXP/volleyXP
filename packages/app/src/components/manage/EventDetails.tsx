"use client";

import { Divider, Heading, Select, Text, TextField } from "@squilp/react";
import { FormattedTextField } from "@volleyxp/react";
import { trpc } from "../../lib/trpc";
import { dayOptions } from "../../lib/eventChoices";
import { useDraft } from "../../lib/useDraft";
import { useManagedEvent } from "./ManageEvent";
import styles from "./manage.module.css";

/** What people see on the event's page, and how long it runs. Each field saves when you leave it. */
export function EventDetails() {
  const { event: e, save } = useManagedEvent();
  const update = trpc.event.update.useMutation();
  const [name, setName] = useDraft(e.name);
  const [about, setAbout] = useDraft(e.description ?? "");

  type Fields = Omit<Parameters<typeof update.mutateAsync>[0], "id">;
  const patch = (what: string, to: Fields, back: Fields) =>
    void save({ what, save: () => update.mutateAsync({ id: e.id, ...to }), undo: () => update.mutateAsync({ id: e.id, ...back }) });

  const choices = dayOptions(e.tournament, e.firstDay, e.days);
  return (
    <div className={styles.page}>
      <div className={styles.heading}>
        <Heading level={2} size="sm">Details</Heading>
        <Text color="muted" variant="body-sm">What people see on this event’s page, and how long it runs.</Text>
      </div>
      <TextField label="Event name" value={name} onValueChange={setName} error={name.trim() ? undefined : "Enter a name."}
        onBlur={() => {
          if (!name.trim()) return;
          if (name.trim() === e.name) setName(e.name);
          else patch("the name", { name: name.trim() }, { name: e.name });
        }} />
      <FormattedTextField label="Description" rows={3} value={about} onValueChange={setAbout}
        onBlur={() => { if (about.trim() !== (e.description ?? "")) patch("the description", { description: about }, { description: e.description }); }} />
      {choices ? (
        <>
          <Divider />
          <div className={styles.pair}>
            {choices.first ? (
              <Select label="First day" value={String(e.firstDay)} options={choices.first} disabled={e.locked}
                onValueChange={(day) => patch("the first day", { firstDay: Number(day) }, { firstDay: e.firstDay })} />
            ) : null}
            <Select label="Number of days" value={String(e.days)} options={choices.days} disabled={e.locked}
              onValueChange={(days) => patch("the number of days", { days: Number(days) }, { days: e.days })} />
          </div>
          {choices.tooLong ? <Text color="danger" variant="body-sm">This runs past the tournament’s last day.</Text> : null}
          <Text color="muted" variant="body-sm">
            {e.locked ? "Matches have been made, so its days can’t change." : e.days > 1 ? "Each stage has a day, which you choose in its settings." : "With more than one day, each stage gets a day."}
          </Text>
        </>
      ) : null}
    </div>
  );
}
