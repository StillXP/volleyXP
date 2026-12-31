"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Link, Text } from "@squilp/react";
import { addDays } from "../../lib/days";
import { courtsOf } from "../../lib/formatEdit";
import { usualTeams } from "../../lib/formatPlan";
import { matchPollInterval, WAITING_POLL_MS } from "../../lib/pollInterval";
import type { EnteredScore } from "../../lib/scoreSheet";
import { pairText, wonByForfeit, type StageMatch } from "../../lib/stageView";
import { trpc } from "../../lib/trpc";
import { ownTimeZone } from "../../lib/venueTime";
import type { MatchMove } from "../stage/MatchTimeDialog";
import { StageDetailsDialog, type StageDetails } from "../stage/StageDetailsDialog";
import { StagePage, type Arrival } from "../stage/StagePage";
import { useManagedEvent } from "./ManageEvent";
import styles from "./manage.module.css";

const scoreOf = (match: StageMatch): EnteredScore => ({
  sets: match.games.map(({ team1Score, team2Score }) => ({ team1Score, team2Score })),
  forfeitWinnerId: wonByForfeit(match) ? match.winnerId : null,
});

const scheduleOf = (schedules: { key: string; start: number; minutes: number }[], stageId: string) => {
  const own = schedules.find((s) => s.key === stageId);
  return own ? { start: own.start, minutes: own.minutes } : null;
};

const reason = (error: unknown) => (error instanceof Error && error.message ? error.message : "Check your connection and try again.");

// Each stage is its own page, so this says how the next one was reached.
let arriving: Arrival | null = null;

/** One of the event's stages: its teams to confirm, then its matches to score. */
export function EventStage({ stageId }: { stageId: string }) {
  const { event: e, save } = useManagedEvent();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [arrival] = useState(arriving);
  useEffect(() => { arriving = null; }, []);
  const format = trpc.event.getFormat.useQuery({ eventId: e.id });
  const known = !!format.data?.stages.some((s) => s.key === stageId);
  const progress = trpc.event.getProgress.useQuery({ eventId: e.id }, { enabled: e.locked });
  const stage = trpc.stage.getManaged.useQuery({ stageId }, { enabled: known, refetchInterval: (query) => matchPollInterval(query.state.data?.matches) });
  const empty = stage.data?.matches.length === 0;
  const incoming = trpc.stage.incoming.useQuery({ stageId }, { enabled: known && empty, refetchInterval: WAITING_POLL_MS });
  const fill = trpc.stage.fill.useMutation();
  const clear = trpc.stage.clear.useMutation();
  const setScore = trpc.match.setScore.useMutation();
  const saveDetails = trpc.stage.saveDetails.useMutation();
  const move = trpc.match.move.useMutation();
  const putBack = trpc.match.putBack.useMutation();

  const formatHref = `/event/${e.id}/manage/format`;
  const back = <Link href={formatHref} onPress={() => router.push(formatHref)}>Back to format</Link>;
  if (!format.data) return <div className={styles.message}><Text color={format.error ? "danger" : "muted"}>{format.error ? "The stage couldn’t be loaded. Check your connection and try again." : "Loading the stage…"}</Text></div>;
  if (!known) return <div className={styles.message}><Text>This stage isn’t in the event’s format any more.</Text><p>{back}</p></div>;
  if (stage.error && !stage.data) return <div className={styles.message}><Text color="danger">The stage couldn’t be loaded. Check your connection and try again.</Text><p>{back}</p></div>;

  const { stages, rules, days, entryCap } = format.data;
  const { name } = stages.find((s) => s.key === stageId)!;
  const allCourts = e.courts.map((c) => c.id);
  const details: StageDetails = { name, courtIds: courtsOf(format.data, allCourts, stageId), schedule: scheduleOf(format.data.schedules, stageId) };

  const confirm = (teamIds: string[]) =>
    save({ what: "the teams", save: () => fill.mutateAsync({ stageId, teamIds }), undo: () => clear.mutateAsync({ stageId }), said: `${teamIds.length} teams are in ${name}.` });
  const takeOut = () => save({ what: "the teams", save: () => clear.mutateAsync({ stageId }), said: `${name} has no teams now. Confirm them again when you’re ready.` });
  const score = async (match: StageMatch, next: EnteredScore, said: string) => {
    let problem: string | null = null;
    const was = scoreOf(match);
    await save({
      what: "the score",
      said,
      save: async () => {
        try {
          await setScore.mutateAsync({ matchId: match.id, ...next, from: was.sets, fromWinnerId: match.winnerId });
        } catch (error) {
          problem = reason(error);
          throw error;
        }
      },
      undo: () => setScore.mutateAsync({ matchId: match.id, ...was, from: next.sets }),
    });
    return problem;
  };
  const moveTo = async (match: StageMatch, to: MatchMove) => {
    let problem: string | null = null;
    let before: Awaited<ReturnType<typeof move.mutateAsync>>["before"] = [];
    await save({
      what: "the court and time",
      said: `${pairText(match)} moved.`,
      save: async () => {
        try {
          ({ before } = await move.mutateAsync(to));
        } catch (error) {
          problem = reason(error);
          throw error;
        }
      },
      undo: () => putBack.mutateAsync({ tournamentId: e.tournament.id, slots: before }),
    });
    return problem;
  };
  const saveStage = (next: StageDetails) => {
    // Undo puts every match back where it was, so what was moved by hand comes back too.
    let before: Awaited<ReturnType<typeof saveDetails.mutateAsync>>["before"] = [];
    const timeZone = ownTimeZone();
    void save({
      what: "the stage",
      save: async () => { ({ before } = await saveDetails.mutateAsync({ stageId, ...next, timeZone })); },
      undo: () => saveDetails.mutateAsync({ stageId, ...details, timeZone, slots: before }),
    });
  };

  return (
    <>
      <StagePage
        stages={stages} current={stageId} entrants={entryCap ?? usualTeams} rules={rules}
        days={{ count: days, first: e.tournament.startDate && addDays(e.tournament.startDate, e.firstDay - 1) }}
        states={Object.fromEntries(Object.entries(progress.data ?? {}).map(([key, p]) => [key, p.state]))}
        data={stage.data} incoming={incoming.data}
        stageHref={(key) => `${formatHref}/${key}`}
        arrival={arrival} onStage={(key, from) => { arriving = from; router.push(`${formatHref}/${key}`); }} onBack={() => router.push(formatHref)} onRegistration={() => router.push(`/event/${e.id}/manage/registration`)}
        onSettings={() => setEditing(true)} onConfirm={confirm} onClear={takeOut} onScore={score}
        schedule={e.scheduleProblem ? undefined : { courts: e.courts, onMove: moveTo }}
      />
      <StageDetailsDialog stageId={stageId} open={editing} onClose={() => setEditing(false)} saved={details} eventCourts={e.courts} scheduleProblem={e.scheduleProblem} timeZone={e.timeZone} onSave={saveStage} />
    </>
  );
}
