import type { ComponentProps } from "react";
import { Badge, Card, Heading, Icon, Text } from "@squilp/react";
import { TeamIdentity } from "@volleyxp/react";
import { ordinal } from "@volleyxp/core";
import type { Payout } from "../../lib/payouts";
import type { HomePlace } from "../../lib/tournamentHome";
import { placeDetail } from "../../lib/tournamentText";
import styles from "./TournamentHome.module.css";

// What the public pages of a tournament and its events share.

export const Fact = ({ icon, children }: { icon: ComponentProps<typeof Icon>["name"]; children: string }) => (
  <li className={styles.fact}><Icon name={icon} size="sm" /><Text variant="body-sm" color="muted">{children}</Text></li>
);

/** A titled card, such as About or Venue. */
export function Panel({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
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

/** The teams that placed, best first. Only the stage that decides the event has champions and prizes. */
export function Places({ places, payouts, teamSize, main = true }: { places: HomePlace[]; payouts: Payout[]; teamSize: number; main?: boolean }) {
  const plural = teamSize === 1 ? "" : "s";
  const label = (p: HomePlace) => {
    if (p.pool) return <Badge tone="success">{`${p.pool} winner`}</Badge>;
    if (p.place > 1) return <Text variant="label-md" color="muted">{`${ordinal(p.place)} place`}</Text>;
    return main ? <Badge tone="success">{`Champion${plural}`}</Badge> : <Badge>{`Winner${plural}`}</Badge>;
  };
  return (
    <ul className={styles.places}>
      {places.map((p) => (
        <li key={`${p.pool ?? p.place} ${p.name}`}>
          <div className={styles.placeLabel}>{label(p)}</div>
          <TeamIdentity name={p.name} detail={placeDetail(p, main ? payouts : [])} />
        </li>
      ))}
    </ul>
  );
}
