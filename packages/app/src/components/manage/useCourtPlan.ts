import { useEffect, useState } from "react";
import { trpc } from "../../lib/trpc";
import { useManaged, type ManagedTournament } from "./ManageTournament";

/** Which courts the tournament uses, and which of them each event does. */
export interface CourtPlan {
  courtIds: string[];
  events: { eventId: string; courtIds: string[] }[];
}

export const planOf = (t: ManagedTournament): CourtPlan => ({
  courtIds: t.courts.map((c) => c.id),
  events: t.events.map((e) => ({ eventId: e.id, courtIds: e.courtIds })),
});

/**
 * The court plan as people change it. Changes show at once and save in order, each with
 * the whole plan, so quick clicks build on each other. Once nothing is being saved it
 * follows the server again, which also takes back a change that failed.
 */
export function useCourtPlan() {
  const { tournament: t, save, state } = useManaged();
  const setCourts = trpc.tournament.setCourts.useMutation();
  const setStreams = trpc.tournament.setStreams.useMutation();
  const saved = JSON.stringify(planOf(t));
  const [plan, setPlan] = useState<CourtPlan>(() => planOf(t));
  useEffect(() => {
    if (state !== "saving") setPlan(JSON.parse(saved) as CourtPlan);
  }, [saved, state]);

  /** Puts back a plan, and the courts that stages and streams had, which losing a court clears. */
  const restore = async (before: CourtPlan, streams: ManagedTournament["streams"], events = t.events) => {
    const withStages = before.events.map((e) => ({ ...e, stageCourts: events.find((o) => o.id === e.eventId)?.stageCourts }));
    await setCourts.mutateAsync({ id: t.id, ...before, events: withStages });
    if (streams.some((s) => s.courtId)) await setStreams.mutateAsync({ id: t.id, streams });
  };
  const change = (what: string, next: CourtPlan) => {
    const before = plan;
    const { streams, events } = t;
    setPlan(next);
    return save({ what, save: () => setCourts.mutateAsync({ id: t.id, ...next }), undo: () => restore(before, streams, events) });
  };
  return { plan, change, restore };
}
