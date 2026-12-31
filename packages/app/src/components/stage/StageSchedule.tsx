"use client";

import { Combobox, Text, TextField } from "@squilp/react";
import textStyles from "@squilp/tokens/text-styles.module.css";
import { countCourts } from "../../lib/courts";
import { trpc } from "../../lib/trpc";
import { clockOptions, clockText, ownTimeZone, zoneName } from "../../lib/venueTime";
import styles from "./stage.module.css";

/** A schedule as it's typed. Without a start, the stage has none. */
export interface TypedSchedule {
  start: number | null;
  minutes: string;
}

export interface SavedSchedule {
  start: number;
  minutes: number;
}

export const minutesError = ({ start, minutes }: TypedSchedule) =>
  start !== null && !(/^\d+$/.test(minutes.trim()) && Number(minutes) >= 5 && Number(minutes) <= 480) ? "Enter 5 to 480 minutes." : undefined;

/** What it saves as, or null for no schedule. Only for one without an error. */
export const readSchedule = (typed: TypedSchedule): SavedSchedule | null => (typed.start === null ? null : { start: typed.start, minutes: Number(typed.minutes) });

/** When a stage's first match starts and how long each one gets, with what that comes to. */
export function StageSchedule({ stageId, courtIds, value, onChange, saved, problem, timeZone, checked }: {
  stageId: string;
  /** The courts chosen in the same form. */
  courtIds: string[];
  value: TypedSchedule;
  onChange: (next: TypedSchedule) => void;
  saved: SavedSchedule | null;
  /** Why matches can't have times yet. */
  problem: string | null;
  /** The venue's, or null until its first schedule. */
  timeZone: string | null;
  checked: boolean;
}) {
  const error = minutesError(value);
  const schedule = error ? null : readSchedule(value);
  const asked = schedule && { stageId, courtIds, schedule, timeZone: timeZone ?? ownTimeZone() };
  const preview = trpc.stage.previewSchedule.useQuery(asked!, { enabled: !problem && !!asked && courtIds.length > 0, placeholderData: (old) => old });

  if (problem) return <fieldset className={styles.team}><legend className={textStyles["label-lg"]}>Schedule</legend><Text color="muted" variant="body-sm">{problem}</Text></fieldset>;
  const shown = preview.data;
  const time = (at: { minute: number; later: number }) => `${clockText(at.minute)}${at.later > 0 ? " the next day" : ""}`;
  const about = !schedule ? (value.start === null ? "Choose when the first match starts, and every match gets a court and a time." : "")
    : shown === undefined || courtIds.length === 0 ? ""
    : shown === null ? "Matches get their courts and times when you confirm the teams."
    : [
        shown.from && shown.to ? `${shown.matches} ${shown.matches === 1 ? "match" : "matches"} on ${countCourts(shown.courts)}, from ${time(shown.from)} to ${time(shown.to)}.` : "No match left to schedule.",
        shown.matches > 0 && shown.shared && "Times these courts are already taken are skipped.",
        shown.moved > 0 && "Matches you moved yourself stay where they are.",
      ].filter(Boolean).join(" ");
  return (
    <fieldset className={styles.team}>
      <legend className={textStyles["label-lg"]}>Schedule</legend>
      <div className={styles.schedule}>
        <Combobox label="First match" placeholder="Not set" options={clockOptions(saved?.start ?? null)} value={value.start === null ? undefined : String(value.start)} onValueChange={(next) => onChange({ ...value, start: next ? Number(next) : null })} />
        <TextField label="Time for each match" suffix="min" value={value.minutes} onValueChange={(minutes) => onChange({ ...value, minutes })} error={checked ? error : undefined} />
      </div>
      <div role="status"><Text color="muted" variant="body-sm">{about}</Text></div>
      <Text color="muted" variant="body-sm">{`Times are in ${zoneName(timeZone ?? ownTimeZone())}.`}</Text>
    </fieldset>
  );
}
