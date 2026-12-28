"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Dialog, Text, TextField } from "@squilp/react";
import textStyles from "@squilp/tokens/text-styles.module.css";
import { setsText } from "../../lib/formatText";
import { readSets, scoreText, type SetScore } from "../../lib/scoreSheet";
import { wonByForfeit, type StageMatch } from "../../lib/stageView";
import styles from "./stage.module.css";

interface Props {
  /** The match to score as it was when it was opened, or null while closed. */
  match: StageMatch | null;
  /** What it is, such as "Losers final". */
  title: string;
  stageName: string;
  onClose: () => void;
  /** Resolves to why it couldn't be saved, or null once it is. */
  onSave: (match: StageMatch, sets: SetScore[], said: string) => Promise<string | null>;
}

/** Enters or corrects a match's score, a field for each team in each set. */
export function ScoreDialog({ match, title, stageName, onClose, onSave }: Props) {
  const [opened, setOpened] = useState<StageMatch | null>(null);
  const [typed, setTyped] = useState<[string, string][]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"save" | "clear" | null>(null);
  const fields = useRef<HTMLFormElement>(null);
  if (match !== opened) {
    setOpened(match);
    setError("");
    setTyped(match ? Array.from({ length: match.rules.bestOf }, (_, i) => [String(match.games[i]?.team1Score ?? ""), String(match.games[i]?.team2Score ?? "")]) : []);
  }

  // Starts on the set being played: the first without a winner, or the last one played.
  useEffect(() => {
    if (!match) return;
    const next = match.games.findIndex((g) => !g.winnerId);
    const at = next >= 0 ? next : match.status === "COMPLETED" ? Math.max(0, match.games.length - 1) : match.games.length;
    fields.current?.querySelectorAll("input")[at]?.focus();
  }, [match]);

  const names: [string, string] = [match?.team1?.name ?? "", match?.team2?.name ?? ""];
  const read = match ? readSets(typed, match.rules) : { problem: "" };
  const finish = async (kind: "save" | "clear", sets: SetScore[], said: string) => {
    if (busy) return;
    setBusy(kind);
    const problem = await onSave(match!, sets, said);
    setBusy(null);
    if (problem) setError(problem);
    else onClose();
  };
  const submit = () => {
    if ("problem" in read) return setError(read.problem);
    void finish("save", read.scores, read.scores.length > 0 ? `${title}: ${scoreText(names, read)}.` : "Score cleared.");
  };
  const change = (set: number, side: 0 | 1, value: string) => {
    setError("");
    setTyped(typed.map((pair, i) => (i !== set ? pair : side === 0 ? [value, pair[1]] : [pair[0], value])));
  };

  const last = match?.rules.pointsToWinLastGame;
  return (
    <Dialog
      title={title}
      description={match ? `${stageName} · ${setsText(match.rules)}${match.rules.bestOf > 2 && last && last !== match.rules.pointsToWin ? `, last set to ${last}` : ""}` : undefined}
      open={match !== null}
      onOpenChange={(open) => { if (!open) onClose(); }}
      actions={
        <>
          {match && (match.games.length > 0 || match.status === "COMPLETED") ? <Button variant="tertiary" loading={busy === "clear"} onPress={() => void finish("clear", [], "Score cleared. Undo brings it back.")}>Clear score</Button> : null}
          <Button variant="secondary" onPress={onClose}>Cancel</Button>
          <Button loading={busy === "save"} onPress={submit}>Save score</Button>
        </>
      }
    >
      <form ref={fields} className={styles.score} noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {match && wonByForfeit(match) ? <Text color="muted" variant="body-sm">{`${match.winnerId === match.team1Id ? names[0] : names[1]} won by forfeit. A score replaces that.`}</Text> : null}
        {([0, 1] as const).map((side) => (
          <fieldset key={side} className={styles.team}>
            <legend className={textStyles["label-lg"]}>{names[side]}</legend>
            <div className={styles.sets}>
              {typed.map((pair, i) => <TextField key={i} label={`Set ${i + 1}`} type="number" value={pair[side]} onValueChange={(value) => change(i, side, value)} />)}
            </div>
          </fieldset>
        ))}
        <div role="status"><Text color="muted" variant="body-sm">{error || "problem" in read ? "" : `${scoreText(names, read)}.`}</Text></div>
        <div role="alert">{error ? <Text color="danger" variant="body-sm">{error}</Text> : null}</div>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
