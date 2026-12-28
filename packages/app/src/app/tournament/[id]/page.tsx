"use client";

import { useParams } from "next/navigation";
import { trpc } from "../../../lib/trpc";
import { authClient } from "../../../lib/auth-client";
import { homePollInterval } from "../../../lib/tournamentHome";
import { useDocumentTitle } from "../../../lib/useDocumentTitle";
import { TournamentFrame } from "../../../components/tournament/TournamentFrame";
import { TournamentHome } from "../../../components/tournament/TournamentHome";
import { TournamentMessage } from "../../../components/tournament/TournamentMessage";

export default function TournamentPage() {
  const { id } = useParams<{ id: string }>();
  const { data: session } = authClient.useSession();
  const { data: tournament, isLoading } = trpc.tournament.getById.useQuery({ id }, { refetchInterval: (query) => homePollInterval(query.state.data) });
  useDocumentTitle(tournament?.name ?? (isLoading ? "Loading tournament" : "Tournament not found"));

  if (!tournament) return <TournamentMessage loading={isLoading} />;
  return (
    <TournamentFrame tournament={tournament} value="home">
      <TournamentHome tournament={tournament} isOwner={session?.user.id === tournament.owner.id} />
    </TournamentFrame>
  );
}
