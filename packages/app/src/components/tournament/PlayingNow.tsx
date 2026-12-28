"use client";

import { useRouter } from "next/navigation";
import { Button, Heading } from "@squilp/react";
import { MatchCard } from "@volleyxp/react";
import { phoneMatches } from "../../lib/tournamentHome";
import type { HomeTournament } from "../../lib/tournamentText";
import styles from "./TournamentHome.module.css";

/**
 * The matches being played. A phone shows two of them, one from each event, and a way to
 * the Matches page for the rest (0155); the styles do that, so a wide screen always has
 * them all.
 */
export function PlayingNow({ tournamentId, matches }: { tournamentId: string; matches: HomeTournament["live"] }) {
  const router = useRouter();
  const first = phoneMatches(matches);
  // The two come first on a phone, and in the same order everywhere.
  const rest = matches.filter((m) => !first.includes(m));
  return (
    <section className={styles.section} aria-labelledby="live-heading">
      <div id="live-heading"><Heading level={2} size="md">Playing now</Heading></div>
      <ul className={styles.matches}>
        {[...first, ...rest].map((m, i) => (
          <li key={m.id} className={i >= first.length ? styles.wideOnly : undefined}>
            <MatchCard {...m.card} title={m.title} />
          </li>
        ))}
      </ul>
      {rest.length > 0 ? (
        <div className={styles.phoneOnly}>
          <Button variant="secondary" size="sm" onPress={() => router.push(`/tournament/${tournamentId}/matches`)}>{`See all ${matches.length} live matches`}</Button>
        </div>
      ) : null}
    </section>
  );
}
