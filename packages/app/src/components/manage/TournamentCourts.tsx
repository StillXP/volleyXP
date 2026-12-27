"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Checkbox, Heading, IconButton, Link, Text } from "@squilp/react";
import textStyles from "@squilp/tokens/text-styles.module.css";
import { countCourts, listOf, sharedCourts, surfaceLabel } from "../../lib/courts";
import { addDays, shortDay } from "../../lib/days";
import { eventFinished } from "../../lib/eventSummary";
import { CourtDialog } from "./CourtDialog";
import { useManaged } from "./ManageTournament";
import { useCourtPlan } from "./useCourtPlan";
import styles from "./manage.module.css";
import table from "./TournamentCourts.module.css";

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");

/** Which of the venue's courts each event plays on: a row for each court, a column for each event. */
export function TournamentCourts() {
  const { tournament: t } = useManaged();
  const { plan, change } = useCourtPlan();
  const router = useRouter();
  const [dialog, setDialog] = useState<{ courtId?: string } | null>(null);
  const homeHref = `/tournament/${t.id}/manage/home`;

  if (!t.venue) {
    return (
      <div className={styles.page}>
        <Heading level={2} size="sm">Courts</Heading>
        <Text>Courts are saved with a venue. Choose one in <Link href={homeHref} onPress={() => router.push(homeHref)}>Tournament Home</Link> first.</Text>
      </div>
    );
  }

  const courts = t.courts.filter((c) => plan.courtIds.includes(c.id));
  const spare = [...t.courts.filter((c) => !plan.courtIds.includes(c.id)), ...t.spareCourts.filter((c) => !plan.courtIds.includes(c.id))];
  const events = t.events.map((event) => ({
    ...event,
    courtIds: plan.events.find((e) => e.eventId === event.id)?.courtIds ?? [],
    live: event.status === "IN_PROGRESS",
    finished: eventFinished(event),
  }));
  const open = events.filter((e) => !e.finished);
  // A live event keeps the courts it has, and a finished one doesn't change.
  const locked = (e: (typeof events)[number], on: boolean) => e.finished || (e.live && on);
  const use = (e: (typeof events)[number], ids: string[], on: boolean) => {
    const kept = e.courtIds.filter((id) => !ids.includes(id));
    void change("the courts", { ...plan, events: plan.events.map((p) => (p.eventId === e.id ? { ...p, courtIds: on ? [...kept, ...ids] : kept } : p)) });
  };

  const dayOf = (day: number) => t.startDate && shortDay(addDays(t.startDate, day - 1));
  const severalDays = new Set(events.flatMap((e) => [e.firstDay, e.firstDay + e.days - 1])).size > 1;
  const without = open.filter((e) => e.courtIds.length === 0).map((e) => e.name);
  const cell = (key: string, event: (typeof events)[number], label: string, on: boolean, mixed: boolean, onChange: (on: boolean) => void) => (
    <td key={key} role="cell" className={table.check}>
      <span className={cx(table.phoneLabel, textStyles["body-sm"])} aria-hidden="true">{event.name}</span>
      <Checkbox label={label} hideLabel checked={on} indeterminate={mixed} disabled={locked(event, on)} onCheckedChange={onChange} />
    </td>
  );

  return (
    <div className={table.page}>
      <div className={styles.titleRow}>
        <div className={styles.heading}>
          <Heading level={2} size="sm">Courts</Heading>
          <Text color="muted" variant="body-sm">{`Where each event plays. Check the courts an event can use. Courts are saved with ${t.venue.name}.`}</Text>
        </div>
        <div className={styles.titleAction}><Button iconStart="add" onPress={() => setDialog({})}>Add courts</Button></div>
      </div>

      {courts.length === 0 ? <Text>No courts yet. Add them, then choose which events play on each one.</Text> : (
        <div className={table.region} role="region" aria-label="Courts" tabIndex={0}>
          <table role="table" aria-label="Which courts each event uses" className={table.table}>
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col" className={textStyles["label-md"]}>Court</th>
                {events.map((e) => (
                  <th key={e.id} role="columnheader" scope="col" className={cx(table.event, textStyles["label-md"])}>
                    {e.name}
                    <span className={cx(styles.muted, textStyles.caption)}>{[dayOf(e.firstDay), countCourts(e.courtIds.length)].filter(Boolean).join(" · ")}</span>
                  </th>
                ))}
                <th role="columnheader" scope="col"><span className={table.hidden}>Edit</span></th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {events.length > 0 && courts.length > 1 ? (
                <tr role="row">
                  <th role="rowheader" scope="row" className={textStyles["body-md"]}>All courts</th>
                  {events.map((e) => {
                    const all = e.courtIds.length === courts.length;
                    return cell(e.id, e, `${e.name} on every court`, all, !all && e.courtIds.length > 0, () => use(e, courts.map((c) => c.id), !all));
                  })}
                  <td role="cell" className={table.edit} />
                </tr>
              ) : null}
              {courts.map((court) => (
                <tr key={court.id} role="row">
                  <th role="rowheader" scope="row" className={textStyles["body-md"]}>
                    {court.name}
                    {court.surface ? <span className={cx(styles.muted, textStyles.caption)}>{surfaceLabel(court.surface)}</span> : null}
                  </th>
                  {events.map((e) => {
                    const on = e.courtIds.includes(court.id);
                    return cell(e.id, e, `${e.name} on ${court.name}`, on, false, (next) => use(e, [court.id], next));
                  })}
                  <td role="cell" className={table.edit}><IconButton icon="edit" label={`Edit ${court.name}`} onPress={() => setDialog({ courtId: court.id })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {courts.length > 0 && without.length > 0 ? <Text color="danger" variant="body-sm">{`${listOf(without)} ${without.length > 1 ? "have" : "has"} no courts yet.`}</Text> : null}
      {sharedCourts(open).map(({ day, courtIds }) => {
        const names = courts.filter((c) => courtIds.includes(c.id)).map((c) => c.name);
        const which = names.length === courts.length && names.length > 1 ? "Every court is" : `${names.length > 3 ? `${names.length} courts` : listOf(names)} ${names.length > 1 ? "are" : "is"}`;
        const when = severalDays && dayOf(day) ? ` on ${dayOf(day)}` : "";
        return <Text key={day} color="muted" variant="body-sm">{`${which} used by more than one event${when}. That works if they play at different times.`}</Text>;
      })}
      {spare.length > 0 ? (
        <div className={styles.fields}>
          <Text color="muted" variant="body-sm">{`${t.venue.name} also has ${spare.length > 1 ? "these courts" : "this court"}, which this tournament doesn’t use:`}</Text>
          <div className={table.spare}>
            {spare.map((c) => <Button key={c.id} variant="secondary" iconStart="add" onPress={() => void change("the courts", { ...plan, courtIds: [...plan.courtIds, c.id] })}>{`Add back ${c.name}`}</Button>)}
          </div>
        </div>
      ) : null}
      {events.some((e) => e.live && !e.finished) ? <Text color="muted" variant="body-sm">Once an event is live, you can add courts to it but not take them away, because they may have matches on them.</Text> : null}

      {dialog ? (
        <CourtDialog
          court={courts.find((c) => c.id === dialog.courtId)}
          holding={events.filter((e) => (e.live || e.finished) && e.courtIds.includes(dialog.courtId ?? "")).map((e) => e.name)}
          onRemove={(court) => {
            setDialog(null);
            void change(court.name, {
              courtIds: plan.courtIds.filter((id) => id !== court.id),
              events: plan.events.map((e) => ({ ...e, courtIds: e.courtIds.filter((id) => id !== court.id) })),
            });
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </div>
  );
}
