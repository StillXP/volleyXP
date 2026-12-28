"use client";

import { useRouter } from "next/navigation";
import { Badge, Button, Card, Heading, Link, List, Text } from "@squilp/react";
import { pastText, runBadge, runEventBadge, runEventHref, runEventText, whenWhere, type MyTournaments, type RunTournament } from "../../lib/dashboard";
import { ShowAll } from "./ShowAll";
import styles from "./Dashboard.module.css";

function TournamentCard({ tournament: t }: { tournament: RunTournament }) {
  const router = useRouter();
  const badge = runBadge(t.state);
  const page = `/tournament/${t.id}`;
  return (
    <article aria-labelledby={`run-${t.id}`}>
      <Card>
        <div className={styles.tournament}>
          <div className={styles.group}>
            <div className={styles.name}>
              <div id={`run-${t.id}`}><Heading level={3} size="sm">{t.name}</Heading></div>
              <Badge tone={badge.tone}>{badge.label}</Badge>
            </div>
            <Text variant="body-sm" color="muted">{whenWhere(t)}</Text>
          </div>
          <div className={styles.body}>
            {t.events.length > 0 ? (
              <List
                label={`Events in ${t.name}`}
                items={t.events.map((e) => {
                  const { label, tone } = runEventBadge(e, t.state);
                  const href = runEventHref(e);
                  return { key: e.id, title: e.name, description: runEventText(e), trailing: <Badge size="sm" tone={tone}>{label}</Badge>, href, onPress: () => router.push(href) };
                })}
              />
            ) : (
              <div className={styles.empty}>
                <Text variant="body-sm" color="muted">No events yet.</Text>
                <Button size="sm" variant="secondary" onPress={() => router.push(`${page}/manage/events`)}>Add an event</Button>
              </div>
            )}
          </div>
          <div className={styles.buttons}>
            <Button size="sm" variant="secondary" onPress={() => router.push(`${page}/manage/home`)}>Manage</Button>
            {/* Nobody else can see a draft's page yet. */}
            {t.state !== "draft" ? <Text variant="label-md"><Link href={page} onPress={() => router.push(page)}>View page</Link></Text> : null}
          </div>
        </div>
      </Card>
    </article>
  );
}

/** The tournaments someone runs: what is on and what needs them, then what is over. */
export function Organizing({ running, past, onNew }: Pick<MyTournaments, "running" | "past"> & { onNew: () => void }) {
  const router = useRouter();
  return (
    <div className={styles.view}>
      <section className={styles.section} aria-labelledby="current-heading">
        <div className={styles.titleRow}>
          <div id="current-heading"><Heading level={2} size="md">Current</Heading></div>
          <Button onPress={onNew}>New tournament</Button>
        </div>
        {running.length > 0 ? running.map((t) => <TournamentCard key={t.id} tournament={t} />) : <Text color="muted">Nothing coming up.</Text>}
      </section>
      {past.length > 0 ? (
        <section className={styles.section} aria-labelledby="past-heading">
          <div id="past-heading"><Heading level={2} size="md">Past</Heading></div>
          <ShowAll
            label="Past tournaments"
            what="past tournaments"
            first={3}
            items={past.map((t) => {
              const href = `/tournament/${t.id}/manage/home`;
              return { key: t.id, title: t.name, description: pastText(t), href, onPress: () => router.push(href) };
            })}
          />
        </section>
      ) : null}
    </div>
  );
}
