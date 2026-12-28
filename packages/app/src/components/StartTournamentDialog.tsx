"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Dialog, Text } from "@squilp/react";
import { trpc } from "../lib/trpc";
import { AccountFields, useAccount } from "./account/AccountFields";
import styles from "./account/account.module.css";
import { basicsInput, basicsReady, blankBasics, TournamentBasicsFields } from "./manage/tournamentBasics";

/**
 * Starts a tournament for someone who isn't signed in: its name and days first, then the
 * account that keeps it. Nothing is stored until there is an account.
 */
export function StartTournamentDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const account = useAccount();
  const [step, setStep] = useState<"details" | "account">("details");
  const [basics, setBasics] = useState(blankBasics);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  // True once there is an account, so a tournament that couldn't be saved is tried again without making another.
  const [signedIn, setSignedIn] = useState(false);
  const create = trpc.tournament.create.useMutation();
  const form = useRef<HTMLFormElement>(null);
  const details = step === "details";

  // Back at the details, they start at their first field, as the account's do.
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current && details) form.current?.querySelector("input")?.focus();
    moved.current = true;
  }, [details]);

  const go = (next: typeof step) => {
    setStep(next);
    setChecked(false);
    setError(undefined);
    account.again();
  };
  const close = () => {
    if (busy) return;
    onOpenChange(false);
    go("details");
    setBasics(blankBasics);
    account.reset();
    // Signed in, but without the tournament: the page behind still shows what visitors see.
    if (signedIn) router.refresh();
  };

  const save = async () => {
    try {
      const { id } = await create.mutateAsync(basicsInput(basics));
      router.push(`/tournament/${id}/manage/events`);
      router.refresh();
    } catch (reason) {
      // What is wrong is with the tournament, so back to it.
      go("details");
      setError(reason instanceof Error ? reason.message : "The tournament couldn’t be created. Try again.");
      setBusy(false);
    }
  };
  const submit = async () => {
    if (busy) return;
    if (details) {
      setChecked(true);
      setError(undefined);
      if (!basicsReady(basics)) return;
      if (!signedIn) return go("account");
      setBusy(true);
      return save();
    }
    setBusy(true);
    if (!(await account.enter())) return setBusy(false);
    setSignedIn(true);
    await save();
  };

  const title = details ? "New tournament" : `Save ${basics.name.trim()}`;
  const next = details ? (signedIn ? "Create tournament" : "Continue") : account.joining ? "Create account and save" : "Sign in and save";
  return (
    <Dialog
      title={title}
      description={details ? "You can change all of this later." : account.joining ? "Create an account so you can come back to it." : "Sign in to keep it with your other tournaments."}
      open={open}
      onOpenChange={(opening) => (opening ? onOpenChange(true) : close())}
      actions={
        <>
          {details ? <Button variant="secondary" disabled={busy} onPress={close}>Cancel</Button> : <Button variant="secondary" disabled={busy} onPress={() => go("details")}>Back</Button>}
          <Button loading={busy} onPress={() => void submit()}>{next}</Button>
        </>
      }
    >
      {/* Named, so moving to its first field also says which step this is. */}
      <form ref={form} aria-label={title} className={styles.fields} noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {details ? <TournamentBasicsFields value={basics} onChange={(change) => setBasics((old) => ({ ...old, ...change }))} checked={checked} /> : <AccountFields account={account} busy={busy} />}
        {error ? <Text color="danger"><span role="alert">{error}</span></Text> : null}
        {/* Enter in a field goes on, as the button below does. */}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
