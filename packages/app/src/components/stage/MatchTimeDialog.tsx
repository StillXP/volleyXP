"use client";

import { useState } from "react";
import { Button, Checkbox, Combobox, Dialog, Select, Text } from "@squilp/react";
import { trpc } from "../../lib/trpc";
import { pairText, type StageMatch } from "../../lib/stageView";
import { clockOptions, ownTimeZone } from "../../lib/venueTime";
import styles from "./stage.module.css";

/** Where and when a match is moved to, as match.move takes it. */
export interface MatchMove {
  matchId: string;
  courtId: string;
  minute: number;
  moveLater: boolean;
  timeZone: string;
}

/** Changes one match's court and start time, and says what that would run into. */
export function MatchTimeDialog({ match, courts, onClose, onSave }: {
  /** The match as it was when this was opened. */
  match: StageMatch;
  /** The event's courts. */
  courts: { id: string; name: string }[];
  onClose: () => void;
  /** Resolves to why it couldn't be saved, or null once it is. */
  onSave: (move: MatchMove) => Promise<string | null>;
}) {
  const was = { courtId: match.court?.id, minute: match.startMinute ?? null };
  const [courtId, setCourtId] = useState(was.courtId);
  const [minute, setMinute] = useState(was.minute);
  const [later, setLater] = useState(true);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");

  // Later matches follow only when it keeps its court: on another one, nothing after it changes.
  const canFollow = was.minute !== null && courtId === was.courtId;
  const changed = courtId !== was.courtId || minute !== was.minute;
  const move: MatchMove = { matchId: match.id, courtId: courtId ?? "", minute: minute ?? 0, moveLater: canFollow && later, timeZone: ownTimeZone() };
  const ready = courtId !== undefined && minute !== null;
  const check = trpc.match.checkMove.useQuery(move, { enabled: ready && changed });
  const warnings = ready && changed ? (check.data ?? []) : [];

  const submit = async () => {
    setChecked(true);
    if (!ready || busy) return;
    if (!changed) return onClose();
    setBusy(true);
    const problem = await onSave(move);
    setBusy(false);
    if (problem) setFailed(problem);
    else onClose();
  };
  return (
    <Dialog
      title="Court and time"
      description={pairText(match)}
      size="sm"
      open
      onOpenChange={(open) => { if (!open) onClose(); }}
      actions={<><Button variant="secondary" onPress={onClose}>Cancel</Button><Button loading={busy} onPress={() => void submit()}>Save</Button></>}
    >
      <form className={styles.score} noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <Select label="Court" value={courtId} options={courts.map((c) => ({ value: c.id, label: c.name }))} onValueChange={(next) => { setFailed(""); setCourtId(next); }}
          error={checked && courtId === undefined ? "Choose a court." : undefined} />
        <Combobox label="Start time" value={minute === null ? undefined : String(minute)} options={clockOptions(was.minute)} onValueChange={(next) => { setFailed(""); setMinute(next ? Number(next) : null); }}
          error={checked && minute === null ? "Choose a time." : undefined} />
        {canFollow ? <Checkbox label="Move later matches on this court by the same amount" checked={later} onCheckedChange={setLater} /> : null}
        <div role="status" className={styles.warnings}>{warnings.map((text) => <Text key={text} color="warning" variant="body-sm">{text}</Text>)}</div>
        <div role="alert">{failed ? <Text color="danger" variant="body-sm">{failed}</Text> : null}</div>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
