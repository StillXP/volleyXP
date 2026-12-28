"use client";

import type { ComponentProps } from "react";
import { useRouter } from "next/navigation";
import { Badge, Breadcrumbs, Button, Card, Heading, Icon, Link, List, Text } from "@squilp/react";
import { FormattedText, TeamIdentity } from "@volleyxp/react";
import { ordinal } from "@volleyxp/core";
import { dayRange } from "../../lib/days";
import { directionsLink, eventBadge, eventShape, eventStanding, isFull, nextText, placeDetail, prizesText, resultShape, stateBadge, type HomeEvent, type HomeTournament } from "../../lib/tournamentText";
import { useWide } from "../../lib/useWide";
import { PlayingNow } from "./PlayingNow";
import { ShareButton } from "./ShareButton";
import styles from "./TournamentHome.module.css";

const Fact = ({ icon, children }: { icon: ComponentProps<typeof Icon>["name"]; children: string }) => (
  <li className={styles.fact}><Icon name={icon} size="sm" /><Text variant="body-sm" color="muted">{children}</Text></li>
);

function EventCard({ event: e, tournament }: { event: HomeEvent; tournament: HomeTournament }) {
  const router = useRouter();
  const badge = eventBadge(e, tournament.state);
  const prizes = prizesText(e.payouts);
  const view = () => router.push(`/event/${e.id}`);
  // Signing up is on the event's page, which also says when you're already in.
  const signUp = tournament.state === "open" && e.state === "open";
  return (
    <article aria-labelledby={`event-${e.id}`}>
      <Card>
        <div className={styles.event}>
          <div className={styles.eventText}>
            <div className={styles.title}>
              <div id={`event-${e.id}`}><Heading level={3} size="sm">{e.name}</Heading></div>
              <Badge tone={badge.tone}>{badge.label}</Badge>
            </div>
            <Text variant="body-sm" color="muted">{eventShape(e)}</Text>
            <Text variant="body-sm">{eventStanding(e, tournament.state)}</Text>
            {prizes ? <Text variant="body-sm">{prizes}</Text> : null}
          </div>
          <div className={styles.buttons}>
            {signUp ? <Button size="sm" onPress={view}>{isFull(e) ? "Join the waitlist" : "Register"}</Button> : null}
            <Button size="sm" variant="secondary" onPress={view}>View event</Button>
          </div>
        </div>
      </Card>
    </article>
  );
}

function ResultCard({ event: e }: { event: HomeEvent }) {
  const router = useRouter();
  const label = (p: HomeEvent["places"][number]) => {
    const won = `${e.teamSize === 1 ? "Champion" : "Champions"}`;
    if (p.pool) return <Badge tone="success">{`${p.pool} winner`}</Badge>;
    return p.place === 1 ? <Badge tone="success">{won}</Badge> : <Text variant="label-md" color="muted">{`${ordinal(p.place)} place`}</Text>;
  };
  return (
    <article aria-labelledby={`event-${e.id}`}>
      <Card>
        <div className={styles.result}>
          <div className={styles.eventText}>
            <div id={`event-${e.id}`}><Heading level={3} size="sm">{e.name}</Heading></div>
            <Text variant="body-sm" color="muted">{resultShape(e)}</Text>
          </div>
          {e.places.length > 0 ? (
            <ul className={styles.places}>
              {e.places.map((p) => (
                <li key={`${p.pool ?? p.place} ${p.name}`}>
                  <div className={styles.placeLabel}>{label(p)}</div>
                  <TeamIdentity name={p.name} detail={placeDetail(p, e.payouts)} />
                </li>
              ))}
            </ul>
          ) : null}
          <div className={styles.buttons}><Button size="sm" variant="secondary" onPress={() => router.push(`/event/${e.id}`)}>View event</Button></div>
        </div>
      </Card>
    </article>
  );
}

/** A titled card, such as About or Venue. */
function Panel({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`${id}-heading`}>
      <Card>
        <div className={styles.panel}>
          <div id={`${id}-heading`}><Heading level={2} size="sm">{title}</Heading></div>
          {children}
        </div>
      </Card>
    </section>
  );
}

/** A tournament's page for anyone: events and open spots, then live scores, then results (Squilp's 0155). */
export function TournamentHome({ tournament: t, isOwner }: { tournament: HomeTournament; isOwner: boolean }) {
  const router = useRouter();
  const beside = useWide("75rem");
  const badge = stateBadge[t.state];
  const done = t.state === "completed";
  // Results are for what is over. An event that never opened stays listed under them.
  const over = done ? t.events.filter((e) => e.state === "completed") : [];
  const events = done ? t.events.filter((e) => e.state !== "completed" && e.state !== "published") : t.events;

  const live = t.live.length > 0 ? <PlayingNow key="live" tournamentId={t.id} matches={t.live} /> : null;
  const next = t.next.length > 0 ? (
    <Panel key="next" id="next" title="Up next">
      <List label="Up next" items={t.next.map((m) => ({ key: m.id, title: m.teams, description: nextText(m) }))} />
    </Panel>
  ) : null;
  const watch = t.streams.length > 0 && (t.state === "live" || done) ? (
    <Panel key="watch" id="watch" title={done ? "Watch again" : "Watch live"}>
      <ul className={styles.links}>{t.streams.map((s) => <li key={s.url + s.name}><Link href={s.url} variant="standalone" external>{s.name}</Link></li>)}</ul>
    </Panel>
  ) : null;
  const results = over.length > 0 ? (
    <section key="results" className={styles.section} aria-labelledby="results-heading">
      <div id="results-heading"><Heading level={2} size="md">Results</Heading></div>
      {over.map((e) => <ResultCard key={e.id} event={e} />)}
    </section>
  ) : null;
  const list = events.length > 0 || t.events.length === 0 ? (
    <section key="events" className={styles.section} aria-labelledby="events-heading">
      <div id="events-heading"><Heading level={2} size="md">Events</Heading></div>
      {events.length === 0 ? <Text color="muted">No events have been published yet.</Text> : events.map((e) => <EventCard key={e.id} event={e} tournament={t} />)}
    </section>
  ) : null;
  const about = t.description ? <Panel key="about" id="about" title="About"><FormattedText>{t.description}</FormattedText></Panel> : null;
  const venue = t.location ? (
    <Panel key="venue" id="venue" title="Venue">
      <div className={styles.eventText}>
        <Text variant="label-md">{t.location.name}</Text>
        {t.location.address ? <Text variant="body-sm" color="muted">{t.location.address}</Text> : null}
      </div>
      {t.location.notes ? <Text variant="body-sm">{t.location.notes}</Text> : null}
      {t.location.address ? <div><Link href={directionsLink({ name: t.location.name, address: t.location.address })} variant="standalone" external>Get directions</Link></div> : null}
    </Panel>
  ) : null;

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.wideHeader}>
          <Breadcrumbs items={[{ label: "Tournaments", href: "/", onPress: () => router.push("/") }, { label: t.name }]} />
        </div>
        <div className={styles.title}>
          {/* On a phone the Top app bar has the title. */}
          <div className={styles.wideHeader}><Heading level={1} size="lg">{t.name}</Heading></div>
          <Badge tone={badge.tone} size="sm">{badge.label}</Badge>
        </div>
        <ul className={styles.facts}>
          {t.startDate ? <Fact icon="date">{dayRange(t.startDate, t.endDate)}</Fact> : null}
          {t.location ? <Fact icon="location">{[t.location.name, t.location.address].filter(Boolean).join(" · ")}</Fact> : null}
          <Fact icon="team">{`Hosted by ${t.owner.name}`}</Fact>
        </ul>
        <div className={styles.buttons}>
          {isOwner ? <Button size="sm" variant="secondary" iconStart="edit" onPress={() => router.push(`/tournament/${t.id}/manage/home`)}>Manage tournament</Button> : null}
          <ShareButton title={t.name} label={done ? "Share results" : "Share"} />
        </div>
      </div>

      {/* One column in the order people need it, or two with what doesn't change at the side. */}
      {beside ? (
        <div className={styles.columns}>
          <div className={styles.column}>{[live, next, results, list, about]}</div>
          {watch || venue ? <div className={styles.column}>{[watch, venue]}</div> : null}
        </div>
      ) : (
        <div className={styles.column}>{done ? [results, list, about, watch, venue] : [live, watch, next, list, about, venue]}</div>
      )}
    </div>
  );
}
