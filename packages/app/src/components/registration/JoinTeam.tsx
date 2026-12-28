"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Badge, Button, Card, EmptyState, Heading, Text } from "@squilp/react";
import { authClient } from "../../lib/auth-client";
import { dayRange } from "../../lib/days";
import { trpc } from "../../lib/trpc";
import { useDocumentTitle } from "../../lib/useDocumentTitle";
import { AccountDialog } from "../account/AccountDialog";
import { Fact } from "../tournament/parts";
import home from "../tournament/TournamentHome.module.css";
import { Players } from "./Players";
import styles from "./JoinTeam.module.css";

/** Where a teammate lands from a captain's invite link: who asked them, to what, and a way in. */
export function JoinTeam({ code }: { code: string }) {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const [asking, setAsking] = useState(false);
  // No retries: a link that isn't valid won't become valid by asking again.
  const { data, isLoading } = trpc.registration.getInvite.useQuery({ code }, { retry: false });
  const mine = trpc.registration.mine.useQuery({ eventId: data?.event.id ?? "" }, { enabled: Boolean(session && data) });
  const join = trpc.registration.join.useMutation();
  useDocumentTitle(data ? `Join ${data.team.name}` : isLoading ? "Loading invite" : "Invite link not valid");

  if (isLoading) return <div className={styles.page}><Text color="muted"><span role="status">Loading invite…</span></Text></div>;
  if (!data) {
    return (
      <div className={styles.page}>
        <EmptyState
          icon="error"
          title="This invite link isn’t valid"
          headingLevel={1}
          description="The team may have withdrawn, or the captain made a new link. Ask them for the latest one."
          action={<Button variant="secondary" onPress={() => router.push("/")}>See all tournaments</Button>}
        />
      </div>
    );
  }

  const { team, event, spotsLeft, registrationOpen } = data;
  const { tournament: t } = event;
  const captain = team.players.find((p) => p.captain)?.name;
  const eventHref = `/event/${event.id}`;
  const save = async () => {
    try {
      await join.mutateAsync({ code });
      router.push(eventHref);
    } catch {
      // join.error says why, on the page.
    }
  };

  const current = session ? mine.data?.team : undefined;
  const full = spotsLeft === 0;
  let note: { tone: "info" | "warning"; text: string } | null = null;
  if (current) note = current.id === team.id ? { tone: "info", text: "You’re on this team." } : { tone: "warning", text: `You’re already on ${current.name} in this event. Leave that team first to join this one.` };
  else if (!registrationOpen) note = { tone: "warning", text: "Registration is closed, so nobody can join right now." };
  else if (full) note = { tone: "info", text: `There’s no room left. Ask ${captain ?? "the captain"} if a spot opens up, or register your own team.` };

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <Card {...(t.image && { media: <div className={styles.picture}><img src={t.image} alt="" /></div> })}>
          <div className={styles.content}>
            <div className={styles.heading}>
              <div>
                {!registrationOpen ? <Badge>Registration closed</Badge> : full ? <Badge>Team full</Badge> : <Badge tone="info">{spotsLeft === 1 ? "1 spot left" : `${spotsLeft} spots left`}</Badge>}
              </div>
              <Heading level={1} size="lg">{`Join ${team.name}`}</Heading>
              <Text color="muted">{`${captain ? `${captain} invited you` : "You’re invited"} to play ${event.name} in ${t.name}.`}</Text>
            </div>
            {t.startDate || t.venue ? (
              <ul className={home.facts}>
                {t.startDate ? <Fact icon="date">{dayRange(t.startDate, t.endDate)}</Fact> : null}
                {t.venue ? <Fact icon="location">{t.venue}</Fact> : null}
              </ul>
            ) : null}
            <Players players={team.players.map((p, i) => ({ key: String(i), ...p }))} open={spotsLeft} />
            {note ? <Alert tone={note.tone}>{note.text}</Alert> : null}
            {join.error && !note ? <div role="alert"><Text color="danger">{join.error.message}</Text></div> : null}
            <div className={styles.actions}>
              {current ? (
                <Button size="lg" onPress={() => router.push(eventHref)}>See your team</Button>
              ) : (
                <>
                  {note ? null : <Button size="lg" loading={join.isPending && !asking} onPress={() => { if (session) void save(); else setAsking(true); }}>{`Join ${team.name}`}</Button>}
                  <Button size="lg" variant="secondary" onPress={() => router.push(eventHref)}>See the event</Button>
                </>
              )}
            </div>
          </div>
        </Card>
      </div>
      <AccountDialog
        open={asking}
        onOpenChange={setAsking}
        title={`Join ${team.name}`}
        why={{ create: "Create an account to take your spot.", signIn: "Sign in to take your spot." }}
        action={{ create: "Create account and join", signIn: "Sign in and join" }}
        onSignedIn={save}
      />
    </div>
  );
}
