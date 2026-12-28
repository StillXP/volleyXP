"use client";

import { useParams } from "next/navigation";
import { trpc } from "../../../../lib/trpc";
import { teamsPollInterval } from "../../../../lib/tournamentTeams";
import { useDocumentTitle } from "../../../../lib/useDocumentTitle";
import { TournamentFrame } from "../../../../components/tournament/TournamentFrame";
import { TournamentMessage } from "../../../../components/tournament/TournamentMessage";
import { TournamentTeams } from "../../../../components/tournament/TournamentTeams";

export default function TournamentTeamsPage() {
  const { id } = useParams<{ id: string }>();
  const { data: tournament, isLoading } = trpc.tournament.getTeams.useQuery({ id }, { refetchInterval: (query) => teamsPollInterval(query.state.data) });
  useDocumentTitle(tournament ? `Teams · ${tournament.name}` : isLoading ? "Loading teams" : "Tournament not found");

  if (!tournament) return <TournamentMessage loading={isLoading} />;
  return (
    <TournamentFrame tournament={tournament} value="teams">
      <TournamentTeams tournament={tournament} />
    </TournamentFrame>
  );
}
