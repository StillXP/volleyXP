"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Breadcrumbs, Button, EmptyState, Heading } from "@squilp/react";
import textStyles from "@squilp/tokens/text-styles.module.css";
import { FilterBar, MatchCard } from "@volleyxp/react";
import { shortDay } from "../../lib/days";
import { VenueTimes } from "./VenueTimes";
import { byDay, filterMatches, matchDays, today, type MatchesPage } from "../../lib/tournamentMatches";
import styles from "./TournamentHome.module.css";

type Match = MatchesPage["matches"][number];

/** How many finished matches a phone shows before the rest are asked for. */
const PHONE_FINISHED = 3;

function Cards({ matches, hidden = () => false }: { matches: Match[]; hidden?: (match: Match) => boolean }) {
  return (
    <ul className={styles.matches}>
      {matches.map((m) => <li key={m.id} className={hidden(m) ? styles.wideOnly : undefined}><MatchCard {...m.card} title={m.title} /></li>)}
    </ul>
  );
}

/** Matches under a heading for each day, when there are several. A phone leaves out the `hidden` ones. */
function Groups({ id, title, matches, days, hidden = () => false, children }: { id: string; title: string; matches: Match[]; days: boolean; hidden?: (match: Match) => boolean; children?: React.ReactNode }) {
  return (
    <section className={styles.section} aria-labelledby={`${id}-heading`}>
      <div id={`${id}-heading`}><Heading level={2} size="md">{title}</Heading></div>
      {byDay(matches, days).map((group) => (
        <div key={group.matches[0]!.id} className={[styles.group, group.matches.every(hidden) && styles.wideOnly].filter(Boolean).join(" ")}>
          {group.label ? <h3 className={[styles.start, textStyles["label-md"]].join(" ")}>{group.label}</h3> : null}
          <Cards matches={group.matches} hidden={hidden} />
        </div>
      ))}
      {children}
    </section>
  );
}

/** Every match in a tournament: being played, up next, then finished (Squilp's 0156). */
export function TournamentMatches({ tournament: t }: { tournament: MatchesPage }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<Record<string, string>>();
  const [all, setAll] = useState(false);

  const days = matchDays(t.matches);
  // During the tournament it opens on today's matches, until someone picks for themselves.
  const now = today();
  const values = chosen ?? { day: days.length > 1 && days.includes(now) ? now : "" };
  const events = t.events.filter((e) => t.matches.some((m) => m.eventId === e.id));
  const filters = [
    ...(events.length > 1 ? [{ key: "event", label: "Event", allLabel: "All events", options: events.map((e) => ({ value: e.id, label: e.name })) }] : []),
    ...(days.length > 1 ? [{ key: "day", label: "Day", allLabel: "All days", options: days.map((d) => ({ value: d, label: shortDay(d) })) }] : []),
  ];

  const shown = filterMatches(t.matches, { query, event: values.event, day: values.day });
  const live = shown.filter((m) => m.card.status === "live");
  const next = shown.filter((m) => m.card.status === "upcoming");
  const over = shown.filter((m) => m.card.status === "completed");
  const mixed = days.length > 1 && !values.day;
  const playing = t.matches.filter((m) => m.card.status === "live").length;
  const rest = new Set(all ? [] : over.slice(PHONE_FINISHED).map((m) => m.id));

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.wideHeader}>
          <Breadcrumbs items={[{ label: "Tournaments", href: "/", onPress: () => router.push("/") }, { label: t.name, href: `/tournament/${t.id}`, onPress: () => router.push(`/tournament/${t.id}`) }, { label: "Matches" }]} />
        </div>
        <div className={styles.title}>
          {/* On a phone the Top app bar has the title. */}
          <div className={styles.wideHeader}><Heading level={1} size="lg">Matches</Heading></div>
          {playing > 0 ? <Badge tone="live" size="sm">{`${playing} live`}</Badge> : null}
        </div>
      </div>
      {t.matches.length === 0 ? (
        <EmptyState icon="time" title="No matches yet" description="They show here once an event’s first matches are made." />
      ) : (
        <>
          <div className={styles.filters}>
            <FilterBar
              filters={filters}
              values={values}
              onValuesChange={setChosen}
              searchLabel="Search teams"
              query={query}
              onQueryChange={setQuery}
              resultCount={shown.length}
              resultText={(n) => (n === 1 ? "1 match" : `${n} matches`)}
            />
          </div>
          {shown.length === 0 ? (
            <EmptyState icon="search" title="No matches found" description="Try another team, event or day." action={<Button variant="secondary" onPress={() => { setQuery(""); setChosen({}); }}>Show all matches</Button>} />
          ) : null}
          {next.some((m) => m.card.startTime) ? <VenueTimes zone={t.timeZone} /> : null}
          {live.length > 0 ? (
            <section className={styles.section} aria-labelledby="live-heading">
              <div id="live-heading"><Heading level={2} size="md">Playing now</Heading></div>
              <Cards matches={live} />
            </section>
          ) : null}
          {next.length > 0 ? <Groups id="next" title="Up next" matches={next} days={mixed} /> : null}
          {over.length > 0 ? (
            <Groups id="finished" title="Finished" matches={over} days={mixed} hidden={(m) => rest.has(m.id)}>
              {over.length > PHONE_FINISHED ? (
                <div className={styles.phoneOnly}>
                  <Button variant="secondary" size="sm" onPress={() => setAll(!all)}>{all ? "Show fewer matches" : `Show all ${over.length} finished matches`}</Button>
                </div>
              ) : null}
            </Groups>
          ) : null}
        </>
      )}
    </div>
  );
}
