"use client";

import { useRouter } from "next/navigation";
import { Badge, Button, EmptyState, Heading } from "@squilp/react";
import textStyles from "@squilp/tokens/text-styles.module.css";
import { eventBadge, eventProgress, eventShape } from "../../lib/eventSummary";
import { useManaged } from "./ManageTournament";
import styles from "./manage.module.css";

const cx = (...names: (string | undefined)[]) => names.filter(Boolean).join(" ");

/** Every event in the tournament, with how far each has got. */
export function TournamentEvents() {
  const { tournament } = useManaged();
  const router = useRouter();
  // The form on the tournament's own page, until New event has its dialog.
  const add = <Button iconStart="add" onPress={() => router.push(`/tournament/${tournament.id}#new-event-heading`)}>New event</Button>;
  if (tournament.events.length === 0) {
    return <EmptyState icon="date" title="No events yet" description="An event is one division, such as Women’s Open or Coed Quads." action={add} />;
  }
  return (
    <div className={styles.wide}>
      <div className={styles.titleRow}>
        <Heading level={2} size="sm">Events</Heading>
        {add}
      </div>
      <ul className={styles.events}>
        {tournament.events.map((event) => {
          const { label, tone, solid } = eventBadge(event);
          const href = `/event/${event.id}`;
          return (
            <li key={event.id} className={styles.event}>
              <div className={styles.eventTitle}>
                <h3 className={textStyles["heading-xs"]}>
                  <a href={href} onClick={(e) => {
                    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                    e.preventDefault();
                    router.push(href);
                  }}>{event.name}</a>
                </h3>
                <Badge size="sm" tone={tone} variant={solid ? "solid" : "subtle"} showIcon={false}>{label}</Badge>
              </div>
              <p className={cx(styles.muted, textStyles["body-sm"])}>{eventShape(event, tournament.startDate)}</p>
              <p className={textStyles["body-sm"]}>{eventProgress(event)}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
