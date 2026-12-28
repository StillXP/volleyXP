"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Heading, Link, Text } from "@squilp/react";
import { addDays } from "../../lib/days";
import type { EditedFormat } from "../../lib/formatEdit";
import { usualTeams } from "../../lib/formatPlan";
import { trpc } from "../../lib/trpc";
import { FormatEditor } from "../format/FormatEditor";
import { useManagedEvent } from "./ManageEvent";
import styles from "./manage.module.css";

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
  const [edited, setEdited] = useState<EditedFormat | null>(null);
  const saving = useRef(0);

  // The canvas has no room for a title, so it is only spoken there.
  const title = <div className={styles.spoken}><Heading level={2} size="sm">Format</Heading></div>;
  if (!format.data) {
    return <div className={styles.message}>{title}<Text color={format.error ? "danger" : "muted"}>{format.error ? "The format couldn’t be loaded. Check your connection and try again." : "Loading the format…"}</Text></div>;
  }
  const { rules, days, entryCap } = format.data;
  const shown: EditedFormat = edited ?? format.data;
  const send = ({ stages, courts }: EditedFormat) => () => saveFormat.mutateAsync({ eventId: e.id, stages, courts });
  const change = (next: EditedFormat, said?: string) => {
    setEdited(next);
    saving.current += 1;
    void save({ what: "the format", save: send(next), undo: send(shown), said }).finally(() => {
      saving.current -= 1;
      if (saving.current === 0) setEdited(null);
    });
  };
  const courtsHref = `/tournament/${e.tournament.id}/manage/courts`;
  return (
    <>
      {title}
      <FormatEditor format={shown} entrants={entryCap ?? usualTeams} rules={rules} progress={progress.data} editable={!e.locked} onChange={change} onSay={say} eventCourts={e.courts}
        courtsLink={<Link href={courtsHref} onPress={() => router.push(courtsHref)}>the tournament’s Courts</Link>}
        days={{ count: days, first: e.tournament.startDate && addDays(e.tournament.startDate, e.firstDay - 1) }} />
    </>
  );
}
