"use client";

import { useRouter } from "next/navigation";
import { Badge, Button, Card, EmptyState, Heading, Text } from "@squilp/react";
import textStyles from "@squilp/tokens/text-styles.module.css";
import { TeamIdentity } from "@volleyxp/react";
import { placeText, recordSpoken, recordText, resultText, teamBadge, teamDetail, teamNews, whenWhere, type MyResult, type PlayingTeam } from "../../lib/dashboard";
import { ShowAll } from "./ShowAll";
import styles from "./Dashboard.module.css";

function TeamCard({ team: t }: { team: PlayingTeam }) {
  const router = useRouter();
  const badge = teamBadge(t);
  const news = teamNews(t);
  return (
    <article aria-labelledby={`team-${t.id}`}>
      <Card>
        <div className={styles.card}>
          <div className={styles.group}>
            <div className={styles.name}>
              <div id={`team-${t.id}`}><Heading level={3} size="sm">{t.tournament}</Heading></div>
              <Badge tone={badge.tone}>{badge.label}</Badge>
            </div>
            <Text variant="body-sm" color="muted">{`${t.event.name} · ${whenWhere(t)}`}</Text>
          </div>
          <TeamIdentity name={t.name} detail={teamDetail(t)} />
          {news ? <Text variant="body-sm">{news}</Text> : null}
          <div><Button size="sm" variant="secondary" onPress={() => router.push(`/event/${t.event.id}`)}>View event</Button></div>
        </div>
      </Card>
    </article>
  );
}

/** Where a team finished, over its wins and losses. */
const Finish = ({ result: r }: { result: MyResult }) => (
  <span className={styles.finish}>
    <span className={textStyles["label-md"]}>{placeText(r)}</span>
    <span className={`${textStyles["body-sm"]} ${styles.muted}`} aria-hidden="true">{recordText(r.record)}</span>
    <span className={styles.spoken}>{`, ${recordSpoken(r.record)}`}</span>
  </span>
);

/** The teams someone is on, then how they finished in earlier events. */
export function Playing({ teams, results }: { teams: PlayingTeam[]; results: MyResult[] }) {
  const router = useRouter();
  if (teams.length === 0 && results.length === 0) return <EmptyState icon="team" title="No teams yet" description="Join a team from a tournament’s page, and it shows here." />;
  return (
    <div className={styles.view}>
      <section className={styles.section} aria-labelledby="teams-heading">
        <div id="teams-heading"><Heading level={2} size="md">Your teams</Heading></div>
        {teams.length > 0 ? <ul className={styles.teams}>{teams.map((t) => <li key={t.id}><TeamCard team={t} /></li>)}</ul> : <Text color="muted">Nothing coming up.</Text>}
      </section>
      {results.length > 0 ? (
        <section className={styles.section} aria-labelledby="results-heading">
          <div id="results-heading"><Heading level={2} size="md">Results</Heading></div>
          <ShowAll
            label="Results"
            what="results"
            first={4}
            items={results.map((r) => {
              const href = `/event/${r.eventId}`;
              return { key: r.eventId, title: r.tournament, description: resultText(r), trailing: <Finish result={r} />, href, onPress: () => router.push(href) };
            })}
          />
        </section>
      ) : null}
    </div>
  );
}
