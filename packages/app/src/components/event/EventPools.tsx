"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Accordion, Card, Dialog, Heading } from "@squilp/react";
import type { TeamDestination } from "@volleyxp/core";
import { MatchCard, PoolSheet, StandingsTable } from "@volleyxp/react";
import type { EventPage, EventPageStage } from "../../lib/eventPage";
import { stageSets } from "../../lib/matchFormat";
import { poolFinished, poolStandings } from "../../lib/poolStandings";
import { sheetMatch } from "../../lib/poolSheet";
import { matchCards } from "../../lib/stageView";
import { useWide } from "../../lib/useWide";
import { eventHref } from "../tournament/TournamentFrame";
import home from "../tournament/TournamentHome.module.css";
import { StandingsList } from "./StandingsList";
import styles from "./event.module.css";

/**
 * Each pool's standings with where its teams go next, over its sheet of every result. A
 * phone has a short list of the standings instead, and one pool open at a time to start.
 */
export function EventPools({ stage: s, event: e }: { stage: EventPageStage; event: EventPage }) {
  const router = useRouter();
  const wide = useWide("48rem");
  const [open, setOpen] = useState<string | null>(null);
  const { pools, matches } = s.data;
  const cards = matchCards(s.type, s.data);
  // Only matches of two sets can be drawn, so only they have a third number.
  const draws = stageSets(s.format.matchFormat, e.rules) === 2;
  // A team is seeded in the event, which says more than its place among the four in its pool.
  const seeds = new Map(matches.flatMap((m) => [m.team1, m.team2]).flatMap((t) => (t && t.seed !== null ? [[t.id, t.seed] as const] : [])));
  const targets = [...new Set(s.format.next.map((l) => l.to))];
  const target = (rank: number) => e.stages.find((other) => other.id === s.format.next.find((l) => l.place === rank)?.to);
  const destination = (rank: number): TeamDestination | undefined => {
    const to = target(rank);
    if (!to) return undefined;
    return { label: to.name, tone: to.id === targets[0] ? "success" : "info", ...(to.data.matches.length > 0 && { href: eventHref(e.id, to.id) }) };
  };

  const drawn = pools.map((pool) => {
    const own = matches.filter((m) => m.poolId === pool.id);
    const finished = poolFinished(own);
    const standings = poolStandings(pool.teams, own).map(({ teamId, name, rank, wins, losses, draws: level, setsWon, setsLost }) => ({
      teamId, name, rank, wins, losses, setsWon, setsLost, ...(draws && { draws: level }), destination: finished ? destination(rank) : undefined,
    }));
    const follow = (teamId: string) => {
      const to = target(standings.find((t) => t.teamId === teamId)!.rank);
      if (to) router.push(eventHref(e.id, to.id));
    };
    const teams = [...pool.teams]
      .sort((a, b) => (a.seed ?? Infinity) - (b.seed ?? Infinity))
      // The standings above say where each team goes, except on a phone, where they are a short list.
      .map(({ teamId, name }) => ({ teamId, name, seed: seeds.get(teamId), destination: wide ? undefined : standings.find((t) => t.teamId === teamId)?.destination }));
    const sheet = <PoolSheet caption={`${pool.name} results`} hideCaption teams={teams} matches={own.filter((m) => m.team1Id && m.team2Id).map(sheetMatch)} onMatchPress={setOpen} onDestinationPress={follow} />;
    return { pool, standings, follow, sheet };
  });

  const match = matches.find((m) => m.id === open);
  const card = match && cards.get(match.id);
  return (
    <>
      {wide ? (
        <div className={styles.pools}>
          {drawn.map(({ pool, standings, follow, sheet }) => (
            <section key={pool.id} className={styles.pool} aria-labelledby={`pool-${pool.id}`}>
              <div id={`pool-${pool.id}`}><Heading level={2} size="md">{pool.name}</Heading></div>
              <StandingsTable caption={`${pool.name} standings`} hideCaption teams={standings} onDestinationPress={follow} />
              {sheet}
            </section>
          ))}
        </div>
      ) : (
        <Accordion
          headingLevel={2}
          defaultValue={drawn.slice(0, 1).map(({ pool }) => pool.id)}
          items={drawn.map(({ pool, standings, sheet }) => ({
            value: pool.id,
            title: pool.name,
            content: (
              <div className={styles.pool}>
                <Card>
                  <div className={home.panel}>
                    <Heading level={3} size="sm">Standings</Heading>
                    <StandingsList pool={pool.name} standings={standings} />
                  </div>
                </Card>
                {sheet}
              </div>
            ),
          }))}
        />
      )}
      <Dialog
        title={card ? `${card.team1.name} vs ${card.team2.name}` : "Match"}
        description={match && pools.find((p) => p.id === match.poolId)?.name}
        size="sm"
        open={!!card}
        onOpenChange={(next) => { if (!next) setOpen(null); }}
      >
        {card ? <MatchCard {...card} /> : null}
      </Dialog>
    </>
  );
}
