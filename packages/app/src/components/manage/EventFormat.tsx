"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Heading, Link, Text } from "@squilp/react";
import { addDays } from "../../lib/days";
import type { EditedFormat } from "../../lib/formatEdit";
import { applyTemplate, daysLeft, templateNamed, templateOf, type SavedTemplate, type SizedFormat } from "../../lib/formatTemplates";
import { usualTeams } from "../../lib/formatPlan";
import { trpc } from "../../lib/trpc";
import { FormatEditor } from "../format/FormatEditor";
import { TemplatesDialog } from "../format/TemplatesDialog";
import { useManagedEvent } from "./ManageEvent";
import styles from "./manage.module.css";

const contents = ({ name, teamSize, entryCap, days, stages }: SavedTemplate) => ({ name, teamSize, entryCap, days, stages });

/** The event's stages and how they connect, to change until the first one has its matches, then with how far each has got. */
export function EventFormat() {
  const { event: e, save, say } = useManagedEvent();
  const router = useRouter();
  const format = trpc.event.getFormat.useQuery({ eventId: e.id });
  const saveFormat = trpc.event.saveFormat.useMutation();
  const playing = e.stages.some((s) => s.matches > s.done);
  const progress = trpc.event.getProgress.useQuery({ eventId: e.id }, { enabled: e.locked, refetchInterval: playing ? 15_000 : false });

  // Changes show at once and save in order, each with the whole format, so quick ones build
  // on each other. Once the last is saved, or has failed, the page follows the server again.
  const [edited, setEdited] = useState<SizedFormat | null>(null);
  const saving = useRef(0);

  const [choosing, setChoosing] = useState(false);
  const utils = trpc.useUtils();
  const templates = trpc.template.listMine.useQuery(undefined, { enabled: choosing });
  const teams = trpc.team.getByEvent.useQuery({ eventId: e.id }, { enabled: choosing }).data;
  const keepTemplate = trpc.template.save.useMutation();
  const dropTemplate = trpc.template.delete.useMutation();

  // The canvas has no room for a title, so it is only spoken there.
  const title = <div className={styles.spoken}><Heading level={2} size="sm">Format</Heading></div>;
  if (!format.data) {
    return <div className={`${styles.message} ${styles.overCanvas}`}>{title}<Text color={format.error ? "danger" : "muted"}>{format.error ? "The format couldn’t be loaded. Check your connection and try again." : "Loading the format…"}</Text></div>;
  }
  const { rules } = format.data;
  const shown: SizedFormat = edited ?? format.data;
  // The sizes are sent only when a template changes them, so an edit can't undo a new team limit.
  const send = ({ stages, courts, teamSize, entryCap, days }: SizedFormat, sizes: boolean) => () =>
    saveFormat.mutateAsync({ eventId: e.id, stages, courts, ...(sizes && { teamSize, entryCap, days }) });
  const change = (next: SizedFormat, said?: string, sizes = false) => {
    setEdited(next);
    saving.current += 1;
    void save({ what: "the format", save: send(next, sizes), undo: send(shown, sizes), said }).finally(() => {
      saving.current -= 1;
      if (saving.current === 0) setEdited(null);
    });
  };

  const mine = templates.data ?? [];
  const saveTemplate = (name: string) => {
    const old = templateNamed(mine, name);
    return save({
      what: "the template",
      save: () => keepTemplate.mutateAsync(templateOf(name, shown, rules)),
      // Found by its name, as one that was deleted and put back has a new id.
      undo: old ? () => keepTemplate.mutateAsync(contents(old)) : async () => {
        const made = templateNamed(await utils.template.listMine.fetch(undefined, { staleTime: 0 }), name);
        if (made) await dropTemplate.mutateAsync({ id: made.id });
      },
      said: `${name} ${old ? "replaced" : "saved"}.`,
    });
  };
  const deleteTemplate = (template: SavedTemplate) =>
    save({ what: "the template", save: () => dropTemplate.mutateAsync({ id: template.id }), undo: () => keepTemplate.mutateAsync(contents(template)), said: `${template.name} deleted.` });
  const putTemplate = (template: SavedTemplate) => {
    const count = (...statuses: string[]) => (teams ?? []).filter((t) => statuses.includes(t.status)).length;
    const { format: next, said } = applyTemplate(template, shown, { signed: count("REGISTERED", "CHECKED_IN"), waiting: count("WAITLISTED"), mostDays: daysLeft(e.tournament, e.firstDay) });
    change(next, said, true);
  };
  const courtsHref = `/tournament/${e.tournament.id}/manage/courts`;
  return (
    <>
      {title}
      <FormatEditor format={shown} entrants={shown.entryCap ?? usualTeams} rules={rules} progress={progress.data} editable={!e.locked} onChange={(next: EditedFormat, said) => change({ ...shown, ...next }, said)} onSay={say} onTemplates={() => setChoosing(true)} onManage={(key) => router.push(`/event/${e.id}/manage/format/${key}`)} eventCourts={e.courts}
        courtsLink={<Link variant="subtle" href={courtsHref} onPress={() => router.push(courtsHref)}>the tournament’s Courts</Link>}
        days={{ count: shown.days, first: e.tournament.startDate && addDays(e.tournament.startDate, e.firstDay - 1) }} />
      <TemplatesDialog open={choosing} onOpenChange={setChoosing} eventName={e.name} hasStages={shown.stages.length > 0} locked={e.locked}
        templates={templates.data} failed={templates.error !== null && !templates.data} canApply={teams !== undefined} onSave={saveTemplate} onDelete={deleteTemplate} onApply={putTemplate} />
    </>
  );
}
