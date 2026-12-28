"use client";

import { useParams, useRouter } from "next/navigation";
import { Button, EmptyState } from "@squilp/react";
import { useDocumentTitle } from "../../../../../lib/useDocumentTitle";
import { useEventPage } from "../../../../../lib/useEventPage";
import { EventStage } from "../../../../../components/event/EventStage";
import { eventHref, TournamentFrame } from "../../../../../components/tournament/TournamentFrame";
import { TournamentMessage } from "../../../../../components/tournament/TournamentMessage";

export default function EventStagePage() {
  const { id, stageId } = useParams<{ id: string; stageId: string }>();
  const router = useRouter();
  const { data: event, isLoading } = useEventPage(id);
  const stage = event?.stages.find((s) => s.id === stageId);
  useDocumentTitle(event ? `${stage?.name ?? "No matches yet"} · ${event.name}` : isLoading ? "Loading event" : "Event not found");

  if (!event) return <TournamentMessage loading={isLoading} what="event" />;
  const ready = stage && stage.data.matches.length > 0;
  return (
    <TournamentFrame tournament={event.tournament} value={ready ? stage.id : event.id}>
      {ready ? <EventStage key={stage.id} stage={stage} event={event} /> : (
        <EmptyState icon="time" title="No matches yet" description="They show here once this stage has its teams." action={<Button variant="secondary" onPress={() => router.push(eventHref(event.id))}>Go to the event</Button>} />
      )}
    </TournamentFrame>
  );
}
