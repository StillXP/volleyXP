"use client";

import { EmptyState, Heading, Text } from "@squilp/react";
import { addDays } from "../../lib/days";
import { trpc } from "../../lib/trpc";
import { FormatView } from "../format/FormatView";
import { useManagedEvent } from "./ManageEvent";
import styles from "./manage.module.css";

/** The event's stages and how they connect, with how far each has got. */
export function EventFormat() {
  const { event: e } = useManagedEvent();
  const format = trpc.event.getFormat.useQuery({ eventId: e.id });
  const playing = e.stages.some((s) => s.matches > s.done);
  const progress = trpc.event.getProgress.useQuery({ eventId: e.id }, { enabled: e.locked, refetchInterval: playing ? 15_000 : false });

  // The canvas has no room for a title, so it is only spoken there.
  const title = <div className={styles.spoken}><Heading level={2} size="sm">Format</Heading></div>;
  if (!format.data) {
    return <div className={styles.message}>{title}<Text color={format.error ? "danger" : "muted"}>{format.error ? "The format couldn’t be loaded. Check your connection and try again." : "Loading the format…"}</Text></div>;
  }
  const { stages, rules, days, entryCap } = format.data;
  if (stages.length === 0) {
    return <div className={styles.message}>{title}<EmptyState icon="bracket" title="No stages yet" description="Pools and brackets show here. Adding them comes with the next update." headingLevel={3} /></div>;
  }
  return (
    <>
      {title}
      <FormatView stages={stages} entrants={entryCap ?? 16} rules={rules} progress={progress.data}
        days={{ count: days, first: e.tournament.startDate && addDays(e.tournament.startDate, e.firstDay - 1) }} />
    </>
  );
}
