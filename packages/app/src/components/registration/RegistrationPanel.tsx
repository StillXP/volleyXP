"use client";

import { useRouter } from "next/navigation";
import { Link, Text } from "@squilp/react";
import { trpc } from "../../lib/trpc";
import { registrationPollInterval } from "../../lib/pollInterval";
import { withNext } from "../../lib/safeNext";
import { Panel } from "../tournament/parts";
import { MyTeamPanel } from "./MyTeamPanel";
import { RegisterTeamForm } from "./RegisterTeamForm";

interface Props {
  eventId: string;
  event: { status: string; teamSize: number };
  signedIn: boolean;
  /** Called after any change, so the caller can refetch. */
  onChanged: () => Promise<unknown> | void;
}

/** What a visitor can do about registering: sign in, start a team, or look after theirs. */
export function RegistrationPanel({ eventId, event, signedIn, onChanged }: Props) {
  // Refreshed while registration is open, so a captain sees teammates arrive.
  const mine = trpc.registration.mine.useQuery(
    { eventId },
    { enabled: signedIn, refetchInterval: registrationPollInterval(event.status) }
  );
  const router = useRouter();
  const open = event.status === "REGISTRATION";
  const here = `/event/${eventId}`;

  let body: React.ReactNode;
  if (signedIn && mine.isLoading) {
    body = <div role="status"><Text color="muted">Checking your registration…</Text></div>;
  } else if (mine.data) {
    body = <MyTeamPanel mine={mine.data} teamSize={event.teamSize} eventStatus={event.status} onChanged={onChanged} />;
  } else if (!open) {
    body = <Text color="muted">{event.status === "DRAFT" || event.status === "PUBLISHED" ? "Registration hasn’t opened yet." : "Registration is closed."}</Text>;
  } else if (!signedIn) {
    const link = (label: string, href: string) => <Link href={href} onPress={() => router.push(href)}>{label}</Link>;
    body = <Text>{link("Sign in", withNext("/sign-in", here))} or {link("create an account", withNext("/sign-up", here))} to register a team.</Text>;
  } else {
    body = <RegisterTeamForm eventId={eventId} onChanged={onChanged} />;
  }

  return <Panel id="registration" title={mine.data ? "Your team" : "Register a team"}>{body}</Panel>;
}
