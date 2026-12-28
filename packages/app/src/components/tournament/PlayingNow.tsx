"use client";

import { useState } from "react";
import { Button, Heading } from "@squilp/react";
import { MatchCard } from "@volleyxp/react";
import { phoneMatches } from "../../lib/tournamentHome";
import type { HomeTournament } from "../../lib/tournamentText";
import styles from "./TournamentHome.module.css";

/**
 * The matches being played. A phone shows two of them, one from each event, and the rest
 * on request (0155); the styles do that, so a wide screen always has them all. The button
 * becomes a link to the tournament's matches page once there is one.
 */
export function PlayingNow({ matches }: { matches: HomeTournament["live"] }) {
  const [all, setAll] = useState(false);
  const first = phoneMatches(matches);
  // The two come first on a phone, and in the same order everywhere.
  const rest = matches.filter((m) => !first.includes(m));
  return (
    <section className={styles.section} aria-labelledby="live-heading">
      <div id="live-heading"><Heading level={2} size="md">Playing now</Heading></div>
      <ul className={styles.matches}>
        {[...first, ...rest].map((m, i) => (
          <li key={m.id} className={i >= first.length && !all ? styles.wideOnly : undefined}>
            <MatchCard {...m.card} title={m.title} />
          </li>
        ))}
      </ul>
      {rest.length > 0 ? (
        <div className={styles.phoneOnly}>
          <Button variant="secondary" size="sm" onPress={() => setAll(!all)}>{all ? "Show fewer matches" : `See all ${matches.length} live matches`}</Button>
        </div>
      ) : null}
    </section>
  );
}
