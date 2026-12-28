import { Avatar, Badge, Text } from "@squilp/react";
import styles from "./registration.module.css";

/** Who is on a team, with its captain marked. */
export function Players({ players, open }: { players: { key: string; name: string; captain: boolean }[]; open?: number }) {
  return (
    <div className={styles.tight}>
      <div id="players-label"><Text variant="label-lg">Players</Text></div>
      <ul aria-labelledby="players-label" className={styles.players}>
        {players.map((p) => (
          <li key={p.key} className={styles.row}>
            <Avatar name={p.name} size="sm" decorative />
            <Text as="span">{p.name}</Text>
            {p.captain ? <Badge size="sm">Captain</Badge> : null}
          </li>
        ))}
      </ul>
      {open ? <Text variant="body-sm" color="muted">{open === 1 ? "1 open spot" : `${open} open spots`}</Text> : null}
    </div>
  );
}
