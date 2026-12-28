"use client";

import { useParams } from "next/navigation";
import { authClient } from "../../../lib/auth-client";
import { trpc } from "../../../lib/trpc";
import { useDocumentTitle } from "../../../lib/useDocumentTitle";
import { useEventPage } from "../../../lib/useEventPage";
import { EventOverview } from "../../../components/event/EventOverview";
import { TournamentFrame } from "../../../components/tournament/TournamentFrame";
import { TournamentMessage } from "../../../components/tournament/TournamentMessage";

export default function EventOverviewPage() {
  const { id } = useParams<{ id: string }>();
  const utils = trpc.useUtils();
  const { data: session } = authClient.useSession();
  const { data: event, isLoading } = useEventPage(id);
  useDocumentTitle(event ? `${event.name} · ${event.tournament.name}` : isLoading ? "Loading event" : "Event not found");

  if (!event) return <TournamentMessage loading={isLoading} what="event" />;
  const refresh = () => Promise.all([utils.event.getPage.invalidate({ id }), utils.registration.mine.invalidate({ eventId: id })]);
  return (
    <TournamentFrame tournament={event.tournament} value={event.id}>
      <EventOverview event={event} userId={session?.user.id ?? null} onChanged={refresh} />
    </TournamentFrame>
  );
}
