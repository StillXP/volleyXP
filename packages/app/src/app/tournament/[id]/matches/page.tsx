"use client";

import { useParams } from "next/navigation";
import { trpc } from "../../../../lib/trpc";
import { matchesPollInterval } from "../../../../lib/tournamentMatches";
import { useDocumentTitle } from "../../../../lib/useDocumentTitle";
import { TournamentFrame } from "../../../../components/tournament/TournamentFrame";
import { TournamentMatches } from "../../../../components/tournament/TournamentMatches";
import { TournamentMessage } from "../../../../components/tournament/TournamentMessage";

export default function TournamentMatchesPage() {
  const { id } = useParams<{ id: string }>();
  const { data: tournament, isLoading } = trpc.tournament.getMatches.useQuery({ id }, { refetchInterval: (query) => matchesPollInterval(query.state.data) });
  useDocumentTitle(tournament ? `Matches · ${tournament.name}` : isLoading ? "Loading matches" : "Tournament not found");

  if (!tournament) return <TournamentMessage loading={isLoading} />;
  return (
    <TournamentFrame tournament={tournament} value="matches">
      <TournamentMatches tournament={tournament} />
    </TournamentFrame>
  );
}
