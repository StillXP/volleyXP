"use client";

import { useRouter } from "next/navigation";
import { Badge, Breadcrumbs, Heading } from "@squilp/react";
import { Bracket, MatchCard } from "@volleyxp/react";
import { toBracketView } from "../../lib/bracketView";
import { courtsText } from "../../lib/courts";
import { shortDay } from "../../lib/days";
import { planOf, stageBadges, stageShape, stageState, type EventPage, type EventPageStage } from "../../lib/eventPage";
import { setsText } from "../../lib/formatText";
import { bracketPlace, rulesFor } from "../../lib/matchFormat";
import { isPools } from "../../lib/stageFlow";
import { matchCards, matchName, nowAndNext } from "../../lib/stageView";
import { shortSide } from "../../lib/tournamentHome";
import stagePage from "../stage/stage.module.css";
import { Fact } from "../tournament/parts";
import { eventHref } from "../tournament/TournamentFrame";
import { VenueTimes } from "../tournament/VenueTimes";
import home from "../tournament/TournamentHome.module.css";
import { EventPools } from "./EventPools";

function EventBracket({ stage: s, event: e }: { stage: EventPageStage; event: EventPage }) {
  const { matches } = s.data;
  const cards = matchCards(s.type, s.data);
  const { now, next } = nowAndNext(matches);
  const shown = [...now, ...(next ? [next] : [])];
  const { teams, matchData } = toBracketView(matches);
  const keys = matches.map((m) => m.bracketKey);
  return (
    <>
      {shown.length > 0 ? (
        <section className={home.section} aria-labelledby="now-heading">
          <div id="now-heading"><Heading level={2} size="md">{now.length > 0 ? (next ? "Playing now and next" : "Playing now") : "Up next"}</Heading></div>
          <ul className={home.matches}>
            {shown.map((m) => {
              const card = cards.get(m.id)!;
              return <li key={m.id}><MatchCard {...card} team1={{ ...card.team1, name: shortSide(card.team1) }} team2={{ ...card.team2, name: shortSide(card.team2) }} title={matchName(s.type, m, s.data)} /></li>;
            })}
          </ul>
        </section>
      ) : null}
      <section className={home.section} aria-labelledby="bracket-heading">
        <div id="bracket-heading"><Heading level={2} size="md">Bracket</Heading></div>
        <div className={stagePage.bracket}>
          <Bracket teams={teams} matches={matchData} format={s.type === "DOUBLE_ELIM" ? "double" : "single"} label={s.name} roundNote={(key) => setsText(rulesFor(s.format.matchFormat, e.rules, bracketPlace(key, keys)))} />
        </div>
      </section>
    </>
  );
}

/** One stage of an event for anyone: its pools with their results, or its bracket. */
export function EventStage({ stage: s, event: e }: { stage: EventPageStage; event: EventPage }) {
  const router = useRouter();
  const { tournament: t } = e;
  const step = (label: string, href: string) => ({ label, href, onPress: () => router.push(href) });
  const badge = stageBadges[stageState(s) ?? "upcoming"];
  const pages = e.stages.filter((other) => other.data.matches.length > 0);
  // The last step is a menu of the event's other stages (Squilp's 0143).
  const siblings = pages.length > 1 ? pages.map((p) => ({ ...step(p.name, eventHref(e.id, p.id)), key: p.id, current: p.id === s.id })) : undefined;
  const teams = new Set(s.data.matches.flatMap((m) => [m.team1Id, m.team2Id]).filter(Boolean)).size;
  const shape = stageShape(s, e, planOf(e).get(s.id)!);
  return (
    <div className={home.page}>
      <div className={home.header}>
        <div className={home.wideHeader}>
          <Breadcrumbs items={[step(t.name, `/tournament/${t.id}`), step(e.name, eventHref(e.id)), { label: s.name, siblings }]} />
        </div>
        <div className={home.title}>
          {/* On a phone the Top app bar has the title. */}
          <div className={home.wideHeader}><Heading level={1} size="lg">{s.name}</Heading></div>
          <Badge tone={badge.tone} size="sm">{badge.label}</Badge>
        </div>
        <ul className={home.facts}>
          {s.day ? <Fact icon="date">{shortDay(s.day)}</Fact> : null}
          {s.courts.length > 0 ? <Fact icon="location">{courtsText(s.courts)}</Fact> : null}
          <Fact icon="team">{isPools(s.type) ? shape : `${teams} teams · ${shape}`}</Fact>
        </ul>
        {s.data.matches.some((m) => m.status === "SCHEDULED" && m.scheduledTime) ? <VenueTimes zone={e.timeZone} /> : null}
      </div>
      {isPools(s.type) ? <EventPools stage={s} event={e} /> : <EventBracket stage={s} event={e} />}
    </div>
  );
}
