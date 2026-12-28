"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, Card, EmptyState, Heading, Icon, SearchField, Text } from "@squilp/react";
import { whenWhere } from "../lib/dashboard";
import { homeListPollInterval, homeSections, listedBadge, listedFact, type ListedTournament } from "../lib/homePage";
import { trpc } from "../lib/trpc";
import styles from "./Home.module.css";

/** How many past tournaments show before the rest are asked for. */
const FIRST = 3;

function TournamentCard({ tournament: t }: { tournament: ListedTournament }) {
  const router = useRouter();
  const badge = listedBadge(t);
  const href = `/tournament/${t.id}`;
  return (
    <Card
      href={href}
      onPress={() => router.push(href)}
      media={
        <div className={styles.picture}>
          {/* The name is right below it. */}
          {t.image ? <img src={t.image} alt="" loading="lazy" /> : <Icon name="date" size="xl" color="muted" />}
          {badge ? <div className={styles.badge}><Badge size="sm" variant="solid" tone={badge.tone}>{badge.label}</Badge></div> : null}
        </div>
      }
    >
      <div className={styles.words}>
        <Heading level={3} size="sm">{t.name}</Heading>
        <Text variant="body-sm" color="muted">{whenWhere(t)}</Text>
        <Text variant="body-sm" color="muted">{t.events.length > 0 ? t.events.map((e) => e.name).join(", ") : t.past ? "No events" : "No events yet"}</Text>
        <Text variant="body-sm">{listedFact(t)}</Text>
      </div>
    </Card>
  );
}

function Section({ id, title, tournaments, first }: { id: string; title: string; tournaments: ListedTournament[]; first?: number }) {
  const [all, setAll] = useState(false);
  if (tournaments.length === 0) return null;
  const more = first !== undefined && tournaments.length > first;
  return (
    <section className={styles.section} aria-labelledby={id}>
      <div id={id}><Heading level={2} size="md">{title}</Heading></div>
      <ul className={styles.cards}>
        {(more && !all ? tournaments.slice(0, first) : tournaments).map((t) => <li key={t.id}><TournamentCard tournament={t} /></li>)}
      </ul>
      {more ? (
        <div><Button variant="secondary" size="sm" onPress={() => setAll(!all)}>{all ? "Show fewer past tournaments" : `Show all ${tournaments.length} past tournaments`}</Button></div>
      ) : null}
    </section>
  );
}

/** The tournaments anyone can see: what is on, what is next and what is over. With search, by name or venue. */
export function HomeTournaments({ search }: { search: boolean }) {
  const { data, isLoading } = trpc.tournament.listPublic.useQuery(undefined, { refetchInterval: (query) => homeListPollInterval(query.state.data) });
  const [query, setQuery] = useState("");

  if (isLoading) return <Text color="muted"><span role="status">Loading tournaments…</span></Text>;
  if (!data) return <Text color="danger"><span role="alert">Tournaments couldn’t be loaded. Try again in a moment.</span></Text>;
  if (data.length === 0) return <EmptyState icon="date" title="No tournaments yet" description="They show here once their organizers publish them." />;

  const { live, next, past } = homeSections(data, query);
  const searching = query.trim() !== "";
  const found = live.length + next.length + past.length;
  return (
    <div className={styles.list}>
      {search ? (
        <>
          <div className={styles.search}><SearchField label="Search tournaments" placeholder="Name or venue" value={query} onValueChange={setQuery} /></div>
          <div role="status" className={styles.spoken}>{searching ? (found === 1 ? "1 tournament" : `${found} tournaments`) : ""}</div>
        </>
      ) : null}
      {found === 0 ? <EmptyState icon="search" title="No tournaments found" description="Try another name or venue." action={<Button variant="secondary" onPress={() => setQuery("")}>Show all tournaments</Button>} /> : null}
      <Section id="live-heading" title="Live now" tournaments={live} />
      <Section id="next-heading" title="Coming up" tournaments={next} />
      {/* Someone who searched sees everything that leaves. */}
      <Section id="past-heading" title="Past tournaments" tournaments={past} first={searching ? undefined : FIRST} />
    </div>
  );
}
