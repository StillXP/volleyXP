"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";
import { Button, Heading, IconButton, Link, Select, Text, TextField } from "@squilp/react";
import { trpc } from "../../lib/trpc";
import { streamLink } from "../../lib/streamLink";
import { useSavedRows } from "../../lib/useSavedRows";
import { useManaged, type ManagedTournament } from "./ManageTournament";
import styles from "./manage.module.css";
import own from "./TournamentStreams.module.css";

type Stream = ManagedTournament["streams"][number];

const everywhere = "all";
const blank: Stream = { name: "", url: "", courtId: null };
const complete = ({ name, url, courtId }: Stream): Stream | null => {
  const link = streamLink(url);
  return name.trim() && link ? { name: name.trim(), url: link, courtId } : null;
};

/** Links people can watch, each for one court or the whole tournament. */
export function TournamentStreams() {
  const { tournament: t, save, state } = useManaged();
  const router = useRouter();
  const setStreams = trpc.tournament.setStreams.useMutation();
  const { rows, change, commit, add: addRow, remove: removeRow } = useSavedRows<Stream, Stream>({
    saved: t.streams, toRow: (s) => s, complete, blank, save, state, what: "the streams",
    send: (streams) => setStreams.mutateAsync({ id: t.id, streams }),
  });
  const list = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLDivElement>(null);
  const add = () => {
    addRow();
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>('[role="group"]:last-of-type input')?.focus());
  };
  const remove = (key: number, index: number) => {
    removeRow(key);
    requestAnimationFrame(() => {
      const buttons = list.current?.querySelectorAll<HTMLElement>("[data-remove] button");
      (buttons?.[Math.min(index, buttons.length - 1)] ?? addButton.current?.querySelector<HTMLElement>("button"))?.focus();
    });
  };

  const courtsHref = `/tournament/${t.id}/manage/courts`;
  return (
    <div className={own.page}>
      <div className={styles.titleRow}>
        <div className={styles.heading}>
          <Heading level={2} size="sm">Live Streams</Heading>
          <Text color="muted" variant="body-sm">Links people can watch. A court’s live matches show its stream.</Text>
        </div>
        <div className={styles.titleAction} ref={addButton}><Button iconStart="add" onPress={add}>Add stream</Button></div>
      </div>

      {rows.length === 0 ? <Text>No streams yet. Add a link to YouTube, Twitch or anywhere else people can watch.</Text> : null}
      <div ref={list} className={styles.fields}>
        {rows.map((row, i) => (
          <div key={row.key} role="group" aria-label={row.name.trim() || `Stream ${i + 1}`} className={own.stream}>
            <TextField label="Name" value={row.name} placeholder="Court 1 on YouTube" onValueChange={(name) => change(row.key, { name })} onBlur={() => commit(row.key, {}, "name")}
              error={row.left.name && !row.name.trim() ? "Enter a name." : undefined} />
            <TextField label="Link" type="url" value={row.url} placeholder="https://" onValueChange={(url) => change(row.key, { url })} onBlur={() => commit(row.key, { url: streamLink(row.url) ?? row.url }, "url")}
              error={row.left.url && !streamLink(row.url) ? "Enter a web address, such as https://youtube.com/live." : undefined} />
            <Select
              label="Court"
              value={row.courtId ?? everywhere}
              onValueChange={(value) => commit(row.key, { courtId: value === everywhere ? null : value })}
              options={[
                { value: everywhere, label: "Whole tournament" },
                ...t.courts.map((c) => {
                  const taken = rows.some((r) => r.key !== row.key && r.courtId === c.id);
                  return { value: c.id, label: taken ? `${c.name} (has a stream)` : c.name, disabled: taken };
                }),
              ]}
            />
            <div className={own.remove} data-remove><IconButton icon="remove" label={`Remove ${row.name.trim() || `stream ${i + 1}`}`} onPress={() => remove(row.key, i)} /></div>
          </div>
        ))}
      </div>
      {rows.some((r) => !complete(r)) ? <Text color="muted" variant="body-sm">A stream is saved once it has a name and a link.</Text> : null}
      {rows.length > 0 && t.courts.length === 0 ? <Text color="muted" variant="body-sm">To link a stream to a court, add courts in <Link href={courtsHref} onPress={() => router.push(courtsHref)}>Courts</Link> first.</Text> : null}
    </div>
  );
}
