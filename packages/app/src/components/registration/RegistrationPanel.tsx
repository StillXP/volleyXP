"use client";

import { useEffect, useRef, useState } from "react";
import { Text } from "@squilp/react";
import { trpc } from "../../lib/trpc";
import { registrationPollInterval } from "../../lib/pollInterval";
import { Panel } from "../tournament/parts";
import { MyTeamPanel } from "./MyTeamPanel";
import { RegisterTeamForm } from "./RegisterTeamForm";
import styles from "./registration.module.css";

interface Props {
  eventId: string;
  event: { name: string; status: string; teamSize: number };
  signedIn: boolean;
  /** Called after any change, so the caller can refetch. */
  onChanged: () => Promise<unknown> | void;
}

/** What a visitor can do about registering: start a team, or look after theirs. */
export function RegistrationPanel({ eventId, event, signedIn, onChanged }: Props) {
  // Refreshed while registration is open, so a captain sees teammates arrive.
  const mine = trpc.registration.mine.useQuery(
    { eventId },
    { enabled: signedIn, refetchInterval: registrationPollInterval(event.status) }
  );
  // The form stays while its account is being made, though the person is signed in part of the way through.
  const [starting, setStarting] = useState(false);
  const team = !starting && signedIn ? mine.data : null;

  // The form goes when the team appears, so the focus moves on to the team.
  const root = useRef<HTMLDivElement>(null);
  const had = useRef<boolean>(undefined);
  const has = signedIn && mine.isLoading ? undefined : Boolean(team);
  useEffect(() => {
    if (has === undefined) return;
    if (had.current === false && has && (document.activeElement === document.body || root.current?.contains(document.activeElement))) root.current?.focus();
    had.current = has;
  }, [has]);

  let body: React.ReactNode;
  if (!starting && signedIn && mine.isLoading) {
    body = <div role="status"><Text color="muted">Checking your registration…</Text></div>;
  } else if (!starting && event.status !== "REGISTRATION") {
    body = <Text color="muted">{event.status === "DRAFT" || event.status === "PUBLISHED" ? "Registration hasn’t opened yet." : "Registration is closed."}</Text>;
  } else {
    body = <RegisterTeamForm eventId={eventId} eventName={event.name} signedIn={signedIn} onStarting={setStarting} onChanged={onChanged} />;
  }

  return (
    <div ref={root} tabIndex={-1} className={styles.panel}>
      {team ? <MyTeamPanel mine={team} teamSize={event.teamSize} eventStatus={event.status} onChanged={onChanged} /> : <Panel id="registration" title="Register a team">{body}</Panel>}
    </div>
  );
}
