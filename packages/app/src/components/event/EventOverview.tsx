"use client";

import { useRouter } from "next/navigation";
import { Alert, Badge, Breadcrumbs, Button, Card, Heading, Link, List, Text } from "@squilp/react";
import { FormattedText, TeamIdentity } from "@volleyxp/react";
import { courtsText } from "../../lib/courts";
import { dayRange } from "../../lib/days";
import { pageBadge, planOf, prizeRows, resultsOf, stageBadges, stageLines, stageShape, stageState, teamDetail, type EventPage, type EventPageStage } from "../../lib/eventPage";
import { teamSizeName } from "../../lib/eventSummary";
import { isPools } from "../../lib/stageFlow";
import { liveMatches, nextMatches } from "../../lib/tournamentHome";
import { nextText } from "../../lib/tournamentText";
import { VenueTimes } from "../tournament/VenueTimes";
import { useWide } from "../../lib/useWide";
import { RegistrationPanel } from "../registration/RegistrationPanel";
import { Fact, Panel, Places } from "../tournament/parts";
import { PlayingNow } from "../tournament/PlayingNow";
import { ShareButton } from "../tournament/ShareButton";
import { eventHref } from "../tournament/TournamentFrame";
import home from "../tournament/TournamentHome.module.css";
import styles from "./event.module.css";

/** One stage of the format: what it is, how far it has got and who goes where, with the way to its page once it has matches. */
function StageCard({ stage: s, event: e }: { stage: EventPageStage; event: EventPage }) {
  const router = useRouter();
  const plans = planOf(e);
  const state = stageState(s);
  const badge = state && stageBadges[state];
  return (
    <article aria-labelledby={`stage-${s.id}`}>
      <Card>
        <div className={home.event}>
          <div className={home.eventText}>
            <div className={home.title}>
              <div id={`stage-${s.id}`}><Heading level={3} size="sm">{s.name}</Heading></div>
              {badge ? <Badge tone={badge.tone}>{badge.label}</Badge> : null}
            </div>
            <Text variant="body-sm" color="muted">{stageShape(s, e, plans.get(s.id)!)}</Text>
            {stageLines(s, e, plans).map((line) => <Text key={line} variant="body-sm">{line}</Text>)}
          </div>
          {state ? <Button size="sm" variant="secondary" onPress={() => router.push(eventHref(e.id, s.id))}>{isPools(s.type) ? "View pools" : "View bracket"}</Button> : null}
        </div>
      </Card>
    </article>
  );
}

/** An event's page for anyone: how to join, then live scores, then results, with its format and teams. */
export function EventOverview({ event: e, userId, onChanged }: { event: EventPage; userId: string | null; onChanged: () => Promise<unknown> }) {
  const router = useRouter();
  const beside = useWide("75rem");
  // A monitor has room for what's next at the side too, so the format moves up.
  const monitor = useWide("96rem");
  const badge = pageBadge(e);
  const { tournament: t } = e;
  const done = e.state === "completed";
  const started = done || e.state === "live";
  const isOwner = userId === t.owner.id;
  const entered = e.teams.filter((team) => !team.waiting).length;
  const count = !started && e.entryCap !== null ? `${entered} of ${e.entryCap} teams` : `${entered} ${entered === 1 ? "team" : "teams"}`;

  const live = liveMatches(e.stages, false);
  const next = nextMatches(e.stages.filter((s) => s.data.matches.length > 0));
  const results = done ? resultsOf(e) : [];
  const prizes = prizeRows(e);

  const parts = {
    register: started || t.status === "CANCELLED" ? null : <RegistrationPanel key="register" eventId={e.id} event={e} signedIn={userId !== null} onChanged={onChanged} />,
    live: live.length > 0 ? <PlayingNow key="live" tournamentId={t.id} matches={live} /> : null,
    next: next.length > 0 ? (
      <Panel key="next" id="next" title="Up next">
        <List label="Up next" items={next.map((m) => ({ key: m.id, title: m.teams, description: nextText({ ...m, event: "" }) }))} />
        {next.some((m) => m.time) ? <VenueTimes zone={e.timeZone} /> : null}
      </Panel>
    ) : null,
    results: results.length > 0 ? (
      <Panel key="results" id="results" title="Results">
        {results.map(({ stage, main, places }) => (
          <div key={stage.id} className={home.group}>
            {results.length > 1 ? <Text variant="body-sm" color="muted">{stage.name}</Text> : null}
            <Places places={places} payouts={e.payouts} teamSize={e.teamSize} main={main} />
          </div>
        ))}
      </Panel>
    ) : null,
    format: e.stages.length > 0 ? (
      <section key="format" className={home.section} aria-labelledby="format-heading">
        <div id="format-heading"><Heading level={2} size="md">Format</Heading></div>
        <div className={home.cards}>{e.stages.map((s) => <StageCard key={s.id} stage={s} event={e} />)}</div>
      </section>
    ) : null,
    watch: started && e.streams.length > 0 ? (
      <Panel key="watch" id="watch" title={done ? "Watch again" : "Watch live"}>
        <ul className={home.links}>{e.streams.map((s) => <li key={s.url + s.name}><Link href={s.url} variant="standalone" external>{s.name}</Link></li>)}</ul>
      </Panel>
    ) : null,
    prizes: prizes.length > 0 ? (
      <Panel key="prizes" id="prizes" title="Prizes">
        <dl className={styles.facts}>
          {prizes.map((p) => (
            <div key={p.place}>
              <dt><Text as="span" variant="body-sm" color="muted">{p.place}</Text></dt>
              <dd><Text as="span" variant="label-md">{p.prize}</Text></dd>
            </div>
          ))}
        </dl>
      </Panel>
    ) : null,
    about: e.description ? <Panel key="about" id="about" title="About"><div className={home.about}><FormattedText>{e.description}</FormattedText></div></Panel> : null,
    teams: (
      <Panel key="teams" id="teams" title={started ? "Teams" : "Teams so far"}>
        {e.teams.length === 0 ? <Text color="muted">No teams have signed up yet.</Text> : (
          <ol className={styles.teams}>{e.teams.map((team) => <li key={team.id}><TeamIdentity size="sm" name={team.name} detail={teamDetail(team, e)} /></li>)}</ol>
        )}
      </Panel>
    ),
  };
  const { register, live: playing, next: upNext, results: places, format, watch, prizes: winnings, about, teams } = parts;
  const side = [register, monitor && upNext, watch, winnings].filter(Boolean);

  return (
    <div className={home.page}>
      <div className={home.header}>
        <div className={home.wideHeader}>
          <Breadcrumbs items={[{ label: "Tournaments", href: "/", onPress: () => router.push("/") }, { label: t.name, href: `/tournament/${t.id}`, onPress: () => router.push(`/tournament/${t.id}`) }, { label: e.name }]} />
        </div>
        <div className={home.title}>
          {/* On a phone the Top app bar has the title. */}
          <div className={home.wideHeader}><Heading level={1} size="lg">{e.name}</Heading></div>
          <Badge tone={badge.tone} size="sm">{badge.label}</Badge>
        </div>
        <ul className={home.facts}>
          {e.starts ? <Fact icon="date">{dayRange(e.starts, e.ends)}</Fact> : null}
          {e.courts.length > 0 ? <Fact icon="location">{courtsText(e.courts)}</Fact> : null}
          <Fact icon="team">{`${teamSizeName(e.teamSize)} · ${count}`}</Fact>
        </ul>
        <div className={home.buttons}>
          {isOwner ? <Button size="sm" variant="secondary" iconStart="edit" onPress={() => router.push(`/event/${e.id}/manage/format`)}>Manage event</Button> : null}
          <ShareButton title={`${e.name} · ${t.name}`} label={done ? "Share results" : "Share"} />
        </div>
        {e.status === "DRAFT" ? <Alert>Only you can see this page until you publish the event.</Alert> : null}
      </div>

      {/* One column in the order people need it, or two with what doesn't change at the side. */}
      {beside ? (
        <div className={home.columns}>
          <div className={home.column}>{started ? [playing, monitor ? null : upNext, places, format, about, teams] : [about, format, teams]}</div>
          {side.length > 0 ? <div className={home.column}>{side}</div> : null}
        </div>
      ) : (
        <div className={home.column}>{started ? [playing, places, watch, upNext, format, winnings, about, teams] : [register, about, format, winnings, teams]}</div>
      )}
    </div>
  );
}
