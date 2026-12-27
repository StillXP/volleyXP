"use client";

import { useState } from "react";
import { Button, DatePicker, Divider, Heading, Link, Select, Text, TextField } from "@squilp/react";
import { FormattedTextField } from "@volleyxp/react";
import { trpc } from "../../lib/trpc";
import { addDays, daysBetween } from "../../lib/days";
import { useRouter } from "next/navigation";
import { countCourts } from "../../lib/courts";
import { useManaged } from "./ManageTournament";
import { planOf, useCourtPlan } from "./useCourtPlan";
import { VenueDialog, noVenue, venueOptions } from "./VenueDialog";
import styles from "./manage.module.css";

/** What is being typed, until the saved value changes: from a save, or from Undo. */
function useDraft(saved: string) {
  const [draft, setDraft] = useState(saved);
  const [from, setFrom] = useState(saved);
  if (from !== saved) {
    setFrom(saved);
    setDraft(saved);
  }
  return [draft, setDraft] as const;
}

/** What visitors see on the tournament's page. Each field saves when you leave it. */
export function TournamentHomeForm() {
  const { tournament: t, save } = useManaged();
  const { restore } = useCourtPlan();
  const router = useRouter();
  const utils = trpc.useUtils();
  const update = trpc.tournament.update.useMutation();
  const setLocation = trpc.tournament.setLocation.useMutation();
  const venues = trpc.location.listMine.useQuery();
  const [name, setName] = useDraft(t.name);
  const [about, setAbout] = useDraft(t.description ?? "");
  const [first, setFirst] = useDraft(t.startDate ?? "");
  const [last, setLast] = useDraft(t.endDate ?? "");
  const [left, setLeft] = useState({ first: false, last: false });
  const [dialog, setDialog] = useState<"new" | "edit" | null>(null);

  const patch = (what: string, to: Omit<Parameters<typeof update.mutateAsync>[0], "id">, back: typeof to) =>
    save({ what, save: () => update.mutateAsync({ id: t.id, ...to }), undo: () => update.mutateAsync({ id: t.id, ...back }) });

  const saveName = () => {
    const next = name.trim();
    if (next && next !== t.name) void patch("the name", { name: next }, { name: t.name });
    else if (next) setName(t.name);
  };
  const saveAbout = () => {
    if (about.trim() !== (t.description ?? "")) void patch("About", { description: about }, { description: t.description });
  };
  const dates = { startDate: t.startDate, endDate: t.endDate };
  // Moving the first day moves the last one with it, so the tournament keeps its length.
  const saveFirst = (day: string) => {
    setFirst(day);
    if (!day || day === t.startDate) return;
    const length = t.startDate && t.endDate ? daysBetween(t.startDate, t.endDate) : 0;
    void patch("the dates", { startDate: day, endDate: addDays(day, length) }, dates);
  };
  const saveLast = (day: string) => {
    setLast(day);
    if (!day || day === t.endDate || !t.startDate || day < t.startDate) return;
    void patch("the last day", { endDate: day }, dates);
  };

  const chooseVenue = async (locationId: string | null) => {
    const before = t.venue?.id ?? null;
    const plan = planOf(t);
    const { streams } = t;
    if (locationId === before) return;
    await save({
      what: "the venue",
      save: () => setLocation.mutateAsync({ id: t.id, locationId }),
      undo: async () => {
        await setLocation.mutateAsync({ id: t.id, locationId: before });
        if (before) await restore(plan, streams);
      },
    });
  };

  const { venue } = t;
  const courtsHref = `/tournament/${t.id}/manage/courts`;
  const atVenue = t.courts.length + t.spareCourts.length;
  return (
    <div className={styles.page}>
      <div className={styles.heading}>
        <Heading level={2} size="sm">Tournament Home</Heading>
        <Text color="muted" variant="body-sm">What visitors see on the tournament’s page.</Text>
      </div>

      <TextField label="Tournament name" value={name} onValueChange={setName} onBlur={saveName} error={name.trim() ? undefined : "Enter a name."} />
      <div className={styles.pair}>
        <DatePicker label="First day" value={first} onValueChange={saveFirst} onBlur={() => setLeft({ ...left, first: true })}
          error={left.first && !first && t.startDate ? "Enter a date." : undefined} />
        <DatePicker label="Last day" value={last} onValueChange={saveLast} onBlur={() => setLeft({ ...left, last: true })} min={t.startDate ?? undefined}
          disabled={!t.startDate} error={left.last && !last && t.endDate ? "Enter a date." : undefined} />
      </div>
      <FormattedTextField label="About" value={about} onValueChange={setAbout} onBlur={saveAbout} />

      <Divider />

      <div className={styles.fields}>
        <div className={styles.picker}>
          <Select label="Venue" value={venue?.id ?? noVenue} options={venueOptions(venues.data ?? (venue ? [venue] : []))} disabled={t.venueLocked} onValueChange={(next) => void chooseVenue(next === noVenue ? null : next)} />
          {t.venueLocked ? null : <Button variant="secondary" iconStart="add" onPress={() => setDialog("new")}>New venue</Button>}
        </div>
        <Text color="muted" variant="body-sm">{t.venueLocked ? "Matches have started or have courts, so the venue can’t change." : "Its address, notes and courts come with it."}</Text>
        {venue ? (
          <div className={styles.card}>
            <Text variant="body-sm" color={venue.address ? "default" : "muted"}>{venue.address ?? "No address yet"}</Text>
            {venue.notes ? <Text variant="body-sm" color="muted">{venue.notes}</Text> : null}
            <Text variant="body-sm" color="muted">
              {atVenue === 0 ? "No courts yet" : `${countCourts(atVenue)}${t.spareCourts.length > 0 ? `, ${t.courts.length} used here` : ""}`} · <Link href={courtsHref} variant="subtle" onPress={() => router.push(courtsHref)}>Go to Courts</Link>
            </Text>
            <div className={styles.cardAction}><Button variant="secondary" onPress={() => setDialog("edit")}>Edit venue</Button></div>
          </div>
        ) : null}
      </div>

      {dialog ? (
        <VenueDialog
          venue={dialog === "edit" ? (venue ?? undefined) : undefined}
          others={(venues.data ?? []).filter((v) => dialog === "new" || v.id !== venue?.id)}
          onClose={() => setDialog(null)}
          onSaved={async (saved) => {
            setDialog(null);
            await utils.location.listMine.invalidate();
            if (dialog === "new") await chooseVenue(saved.id);
            else await utils.tournament.getManaged.invalidate({ id: t.id });
          }}
        />
      ) : null}
    </div>
  );
}
