"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Breadcrumbs, Button, EmptyState, Heading } from "@squilp/react";
import { FilterBar, TeamIdentity } from "@volleyxp/react";
import { filterTeams, playersText, type TeamsEvent, type TeamsPage } from "../../lib/tournamentTeams";
import styles from "./TournamentHome.module.css";

/** How many teams an event shows before the rest are asked for. */
const FIRST = 6;

function EventTeams({ event: e, whole }: { event: TeamsEvent; whole: boolean }) {
  const [all, setAll] = useState(false);
  return (
    <section className={styles.section} aria-labelledby={`teams-${e.id}`}>
      <div id={`teams-${e.id}`}><Heading level={2} size="md">{e.name}</Heading></div>
      <ul className={styles.teams}>
        {(whole || all ? e.teams : e.teams.slice(0, FIRST)).map((t) => <li key={t.id}><TeamIdentity name={t.name} detail={playersText(t, e)} /></li>)}
      </ul>
      {!whole && e.teams.length > FIRST ? (
        <div><Button variant="secondary" size="sm" onPress={() => setAll(!all)}>{all ? "Show fewer teams" : `Show all ${e.teams.length} teams`}</Button></div>
      ) : null}
    </section>
  );
}

/** Every team in a tournament, under the event it plays in. */
export function TournamentTeams({ tournament: t }: { tournament: TeamsPage }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<Record<string, string>>({});

  const events = filterTeams(t.events, { query: "" });
  const shown = filterTeams(t.events, { query, event: chosen.event });
  return (
    <div className={styles.page}>
      {/* On a phone the Top app bar has the title. */}
      <div className={styles.wideHeader}>
        <div className={styles.header}>
          <Breadcrumbs items={[{ label: "Tournaments", href: "/", onPress: () => router.push("/") }, { label: t.name, href: `/tournament/${t.id}`, onPress: () => router.push(`/tournament/${t.id}`) }, { label: "Teams" }]} />
          <Heading level={1} size="lg">Teams</Heading>
        </div>
      </div>
      {events.length === 0 ? (
        <EmptyState icon="team" title="No teams yet" description="They show here as they sign up." />
      ) : (
        <>
          <div className={styles.filters}>
            <FilterBar
              filters={events.length > 1 ? [{ key: "event", label: "Event", allLabel: "All events", options: events.map((e) => ({ value: e.id, label: e.name })) }] : []}
              values={chosen}
              onValuesChange={setChosen}
              searchLabel="Search teams"
              query={query}
              onQueryChange={setQuery}
              resultCount={shown.reduce((sum, e) => sum + e.teams.length, 0)}
              resultText={(n) => (n === 1 ? "1 team" : `${n} teams`)}
            />
          </div>
          {shown.length === 0 ? (
            <EmptyState icon="search" title="No teams found" description={events.length > 1 ? "Try another name or event." : "Try another name."} action={<Button variant="secondary" onPress={() => { setQuery(""); setChosen({}); }}>Show all teams</Button>} />
          ) : null}
          {/* Someone who searched or picked an event sees everything that leaves. */}
          {shown.map((e) => <EventTeams key={e.id} event={e} whole={query.trim() !== "" || !!chosen.event} />)}
        </>
      )}
    </div>
  );
}
