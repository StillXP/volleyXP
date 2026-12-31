import { List, Text } from "@squilp/react";
import { standingsRows, type StandingsTeam } from "@volleyxp/core";
import styles from "./event.module.css";

/** A pool's standings as a phone shows them: a line for each team, where the table would be a card. */
export function StandingsList({ pool, standings }: { pool: string; standings: StandingsTeam[] }) {
  return (
    <List
      label={`${pool} standings`}
      items={standingsRows(standings).map((row) => ({
        key: row.teamId,
        title: row.name,
        description: `${row.shown.record.text} · ${row.shown.setRatio.text} set ratio`,
        leading: <span className={styles.rank}><Text as="span" variant="body-sm" color="muted">{row.shown.rank.text}</Text></span>,
      }))}
    />
  );
}
