"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Dialog, Select, Text, TextField } from "@squilp/react";
import textStyles from "@squilp/tokens/text-styles.module.css";
import { trpc } from "../../lib/trpc";
import { dayOptions, maxTeams, teamLimit, teamSizeOptions, tournamentDays } from "../../lib/eventChoices";
import type { StageFormat } from "../../lib/eventFormat";
import { formatSummary, teamSizeName } from "../../lib/eventSummary";
import { FormatPicture, type FormatChoice } from "./FormatPicture";
import type { ManagedTournament } from "./ManageTournament";
import styles from "./manage.module.css";
import own from "./event.module.css";

const choices: { value: FormatChoice; label: string; description: string }[] = [
  { value: "multi", label: "Multi-step", description: "Build your own from any mix of stages." },
  { value: "bracket", label: "Bracket", description: "Single or double elimination." },
  { value: "pools", label: "Round robin", description: "Every team plays each of the others in its pool." },
  { value: "template", label: "Saved template", description: "Start from a format you saved." },
];

const matchFormat = { sets: 3 as const, pointsToWin: 21, pointsToWinLastGame: 15 };
const first = { key: "first", day: 1, matchFormat, next: [] };
const simple: Record<"bracket" | "pools", StageFormat[]> = {
  bracket: [{ ...first, name: "Bracket", type: "DOUBLE_ELIM", poolSize: null }],
  pools: [{ ...first, name: "Pools", type: "POOL_PLAY", poolSize: 4 }],
};
const blank = { name: "", format: "multi" as FormatChoice, template: "", teamSize: "4", limit: "16", firstDay: 1, days: 1 };

/** Starts an event: its name, how it is played, how big it is and when. */
export function NewEventDialog({ tournament, open, onOpenChange }: { tournament: ManagedTournament; open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const [form, setForm] = useState(blank);
  const [checked, setChecked] = useState(false);
  const templates = trpc.template.listMine.useQuery(undefined, { enabled: open }).data ?? [];
  const create = trpc.event.create.useMutation();
  const set = (change: Partial<typeof blank>) => setForm((old) => ({ ...old, ...change }));
  const close = () => {
    onOpenChange(false);
    setForm(blank);
    setChecked(false);
    create.reset();
  };

  const template = form.format === "template" ? templates.find((t) => t.id === form.template) : undefined;
  // A template fills in its sizes, which can still be changed. Its days must fit the tournament.
  const useTemplate = (id: string) => {
    const t = templates.find((x) => x.id === id);
    if (!t) return;
    const room = (tournamentDays(tournament) ?? 31) - form.firstDay + 1;
    set({ format: "template", template: id, teamSize: String(t.teamSize), limit: String(t.entryCap), days: Math.max(1, Math.min(t.days, room)) });
  };
  const days = dayOptions(tournament, form.firstDay, form.days);
  const entryCap = teamLimit(form.limit);

  const submit = async () => {
    setChecked(true);
    if (!form.name.trim() || entryCap === null || create.isPending) return;
    const stages = template
      ? template.stages.map((s) => ({ ...s, day: Math.min(s.day, form.days) }))
      : form.format === "bracket" || form.format === "pools" ? simple[form.format] : undefined;
    try {
      const { id } = await create.mutateAsync({
        tournamentId: tournament.id, name: form.name.trim(), teamSize: Number(form.teamSize), entryCap, firstDay: form.firstDay, days: form.days, ...(stages && { stages }),
      });
      close();
      router.push(`/event/${id}/manage/registration`);
    } catch {
      // create.error says why, in the form.
    }
  };

  return (
    <Dialog
      title="New event"
      description={`In ${tournament.name}. You can change all of this later.`}
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      actions={
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button loading={create.isPending} onPress={() => void submit()}>Create event</Button>
        </>
      }
    >
      <form className={styles.fields} noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <TextField label="Name" required value={form.name} placeholder="Coed Quads" onValueChange={(name) => set({ name })} error={checked && !form.name.trim() ? "Enter a name." : undefined} />
        <fieldset className={own.formats}>
          <legend className={textStyles["label-md"]}>Format</legend>
          {choices.filter((c) => c.value !== "template" || templates.length > 0).map((c) => (
            <label key={c.value} className={own.format}>
              <input type="radio" name="format" value={c.value} checked={form.format === c.value} onChange={() => (c.value === "template" ? useTemplate(templates[0]!.id) : set({ format: c.value }))} />
              <FormatPicture of={c.value} />
              <span>
                <span className={textStyles["label-md"]}>{c.label}</span>
                <span className={`${styles.muted} ${textStyles["body-sm"]}`}>{c.description}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {template ? (
          <Select label="Template" value={template.id} onValueChange={useTemplate} options={templates.map((t) => ({ value: t.id, label: t.name }))}
            description={[teamSizeName(template.teamSize), `${template.entryCap} teams`, formatSummary(template.stages), template.days > 1 && `${template.days} days`].filter(Boolean).join(" · ")} />
        ) : null}
        <div className={styles.pair}>
          <Select label="Players per team" value={form.teamSize} onValueChange={(teamSize) => set({ teamSize })} options={teamSizeOptions(Number(form.teamSize))} />
          <TextField label="Most teams" type="number" value={form.limit} onValueChange={(limit) => set({ limit })} error={checked && entryCap === null ? `Enter a whole number from 2 to ${maxTeams}.` : undefined} />
        </div>
        {days ? (
          <div className={styles.pair}>
            {days.first ? <Select label="First day" value={String(form.firstDay)} options={days.first}
              onValueChange={(day) => set({ firstDay: Number(day), days: Math.max(1, Math.min(form.days, (tournamentDays(tournament) ?? 31) - Number(day) + 1)) })} /> : null}
            <Select label="Number of days" value={String(form.days)} options={days.days} onValueChange={(n) => set({ days: Number(n) })} />
          </div>
        ) : null}
        {create.error ? <Text color="danger"><span role="alert">{create.error.message}</span></Text> : null}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
