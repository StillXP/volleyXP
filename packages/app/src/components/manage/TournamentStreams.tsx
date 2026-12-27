"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Heading, IconButton, Link, Select, Text, TextField } from "@squilp/react";
import { trpc } from "../../lib/trpc";
import { streamLink } from "../../lib/streamLink";
import { useManaged, type ManagedTournament } from "./ManageTournament";
import styles from "./manage.module.css";
import own from "./TournamentStreams.module.css";

type Stream = ManagedTournament["streams"][number];
interface Row extends Stream {
  key: number;
  /** Fields people have left, whose mistakes show. */
  left: { name?: boolean; url?: boolean };
}

const everywhere = "all";
/** What a row would save, or null until it has a name and a web address. */
const complete = ({ name, url, courtId }: Row): Stream | null => {
  const link = streamLink(url);
  return name.trim() && link ? { name: name.trim(), url: link, courtId } : null;
};

/** Links people can watch, each for one court or the whole tournament. */
export function TournamentStreams() {
  const { tournament: t, save, state } = useManaged();
  const router = useRouter();
  const setStreams = trpc.tournament.setStreams.useMutation();
  const nextKey = useRef(0);
  const toRow = (s: Stream): Row => ({ ...s, key: nextKey.current++, left: {} });
  const [rows, setRows] = useState<Row[]>(() => t.streams.map(toRow));
  const list = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLDivElement>(null);

  // Follow the server when it differs from what's here, such as after Undo. Rows that
  // aren't finished yet stay, since only this page knows them.
  const saved = JSON.stringify(t.streams);
  useEffect(() => {
    if (state === "saving") return;
    setRows((now) => {
      const done = now.flatMap((r) => complete(r) ?? []);
      return JSON.stringify(done) === saved ? now : [...(JSON.parse(saved) as Stream[]).map(toRow), ...now.filter((r) => !complete(r) && !r.name.trim() && !r.url.trim())];
    });
  }, [saved, state]);

  const last = useRef(t.streams);
  useEffect(() => { if (state !== "saving") last.current = t.streams; }, [t.streams, state]);
  /** Saves the rows, unless one is unfinished in a way that would drop a stream already saved. */
  const store = (next: Row[], what: string) => {
    const streams = next.flatMap((r) => complete(r) ?? []);
    const before = last.current;
    if (JSON.stringify(streams) === JSON.stringify(before)) return;
    last.current = streams;
    void save({ what, save: () => setStreams.mutateAsync({ id: t.id, streams }), undo: () => setStreams.mutateAsync({ id: t.id, streams: before }) });
  };
  const change = (key: number, to: Partial<Row>) => {
    const next = rows.map((r) => (r.key === key ? { ...r, ...to } : r));
    setRows(next);
    return next;
  };
  const leave = (row: Row, field: "name" | "url") => {
    const link = field === "url" ? streamLink(row.url) : null;
    const next = change(row.key, { left: { ...row.left, [field]: true }, ...(link && { url: link }) });
    const now = next.find((r) => r.key === row.key)!;
    // A saved stream with a mistake in it keeps what was saved until it's fixed.
    if (complete(now)) store(next, "the stream");
  };

  const add = () => {
    setRows([...rows, { name: "", url: "", courtId: null, key: nextKey.current++, left: {} }]);
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>('[role="group"]:last-of-type input')?.focus());
  };
  const remove = (row: Row, index: number) => {
    const next = rows.filter((r) => r.key !== row.key);
    setRows(next);
    store(next, "the stream");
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
            <TextField label="Name" value={row.name} placeholder="Court 1 on YouTube" onValueChange={(name) => change(row.key, { name })} onBlur={() => leave(row, "name")}
              error={row.left.name && !row.name.trim() ? "Enter a name." : undefined} />
            <TextField label="Link" type="url" value={row.url} placeholder="https://" onValueChange={(url) => change(row.key, { url })} onBlur={() => leave(row, "url")}
              error={row.left.url && !streamLink(row.url) ? "Enter a web address, such as https://youtube.com/live." : undefined} />
            <Select
              label="Court"
              value={row.courtId ?? everywhere}
              onValueChange={(value) => {
                const next = change(row.key, { courtId: value === everywhere ? null : value });
                if (complete(next[i]!)) store(next, "the stream");
              }}
              options={[
                { value: everywhere, label: "Whole tournament" },
                ...t.courts.map((c) => {
                  const taken = rows.some((r) => r.key !== row.key && r.courtId === c.id);
                  return { value: c.id, label: taken ? `${c.name} (has a stream)` : c.name, disabled: taken };
                }),
              ]}
            />
            <div className={own.remove} data-remove><IconButton icon="remove" label={`Remove ${row.name.trim() || `stream ${i + 1}`}`} onPress={() => remove(row, i)} /></div>
          </div>
        ))}
      </div>
      {rows.some((r) => !complete(r)) ? <Text color="muted" variant="body-sm">A stream is saved once it has a name and a link.</Text> : null}
      {rows.length > 0 && t.courts.length === 0 ? <Text color="muted" variant="body-sm">To link a stream to a court, add courts in <Link href={courtsHref} onPress={() => router.push(courtsHref)}>Courts</Link> first.</Text> : null}
    </div>
  );
}
