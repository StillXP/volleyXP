"use client";

import { useParams, useRouter } from "next/navigation";
import { Heading, Link, Text } from "@squilp/react";
import { trpc } from "../../../lib/trpc";
import { authClient } from "../../../lib/auth-client";
import { homePollInterval } from "../../../lib/tournamentHome";
import { useDocumentTitle } from "../../../lib/useDocumentTitle";
import { TournamentFrame } from "../../../components/tournament/TournamentFrame";
import { TournamentHome } from "../../../components/tournament/TournamentHome";
import styles from "../../../components/manage/manage.module.css";

export default function TournamentPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const { data: tournament, isLoading } = trpc.tournament.getById.useQuery({ id }, { refetchInterval: (query) => homePollInterval(query.state.data) });
  useDocumentTitle(tournament?.name ?? (isLoading ? "Loading tournament" : "Tournament not found"));

  if (isLoading) return <div className={styles.message}><Text color="muted">Loading tournament…</Text></div>;
  if (!tournament) {
    return (
      <div className={styles.message}>
        <Heading level={1} size="md">Tournament not found</Heading>
        <Text color="muted">It may have been deleted, or the link is wrong.</Text>
        <p><Link href="/" onPress={() => router.push("/")}>See all tournaments</Link></p>
      </div>
    );
  }
  return (
    <TournamentFrame tournament={tournament} value="home">
      <TournamentHome tournament={tournament} isOwner={session?.user.id === tournament.owner.id} />
    </TournamentFrame>
  );
}
