"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Dialog, Link, Text, TextField } from "@squilp/react";
import { authClient } from "../lib/auth-client";
import { trpc } from "../lib/trpc";
import { basicsInput, basicsReady, blankBasics, TournamentBasicsFields } from "./manage/tournamentBasics";
import styles from "./StartTournamentDialog.module.css";

type Step = "details" | "sign-up" | "sign-in";

const blankAccount = { firstName: "", lastName: "", email: "", password: "" };
const PASSWORD_MIN = 8;

/**
 * Starts a tournament for someone who isn't signed in: its name and days first, then the
 * account that keeps it. Nothing is stored until there is an account.
 */
export function StartTournamentDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("details");
  const [basics, setBasics] = useState(blankBasics);
  const [account, setAccount] = useState(blankAccount);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  // True once there is an account, so a tournament that couldn't be saved is tried again without making another.
  const [signedIn, setSignedIn] = useState(false);
  const create = trpc.tournament.create.useMutation();
  const form = useRef<HTMLFormElement>(null);

  // Each step starts at its first field, as the form it opens on does.
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current) form.current?.querySelector("input")?.focus();
    moved.current = true;
  }, [step]);

  const go = (next: Step) => {
    setStep(next);
    setChecked(false);
    setError(undefined);
  };
  const close = () => {
    if (busy) return;
    onOpenChange(false);
    go("details");
    setBasics(blankBasics);
    setAccount(blankAccount);
    // Signed in, but without the tournament: the page behind still shows what visitors see.
    if (signedIn) router.refresh();
  };

  const firstName = account.firstName.trim();
  const lastName = account.lastName.trim();
  const email = account.email.trim();
  const joining = step === "sign-up";
  const errors = {
    firstName: checked && joining && !firstName ? "Enter your first name." : undefined,
    lastName: checked && joining && !lastName ? "Enter your last name." : undefined,
    email: checked && !email ? "Enter your email." : undefined,
    password: !checked ? undefined : !account.password ? (joining ? "Choose a password." : "Enter your password.") : joining && account.password.length < PASSWORD_MIN ? `Use at least ${PASSWORD_MIN} characters.` : undefined,
  };
  const accountReady = Boolean(email && account.password && (!joining || (firstName && lastName && account.password.length >= PASSWORD_MIN)));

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
    setChecked(true);
    setError(undefined);
    if (step === "details") {
      if (!basicsReady(basics)) return;
      if (!signedIn) return go("sign-up");
      setBusy(true);
      return save();
    }
    if (!accountReady) return;
    setBusy(true);
    try {
      const result = joining
        ? await authClient.signUp.email({ email, password: account.password, name: `${firstName} ${lastName}`, firstName, lastName })
        : await authClient.signIn.email({ email, password: account.password });
      if (result.error) throw new Error(result.error.message);
    } catch (reason) {
      setError((reason instanceof Error && reason.message) || (joining ? "The account couldn’t be created. Try again." : "You couldn’t be signed in. Try again."));
      setBusy(false);
      return;
    }
    setSignedIn(true);
    await save();
  };

  const set = (change: Partial<typeof blankAccount>) => setAccount((old) => ({ ...old, ...change }));
  const title = step === "details" ? "New tournament" : `Save ${basics.name.trim()}`;
  const next = step === "details" ? (signedIn ? "Create tournament" : "Continue") : joining ? "Create account and save" : "Sign in and save";
  return (
    <Dialog
      title={title}
      description={step === "details" ? "You can change all of this later." : joining ? "Create an account so you can come back to it." : "Sign in to keep it with your other tournaments."}
      open={open}
      onOpenChange={(opening) => (opening ? onOpenChange(true) : close())}
      actions={
        <>
          {step === "details" ? <Button variant="secondary" disabled={busy} onPress={close}>Cancel</Button> : <Button variant="secondary" disabled={busy} onPress={() => go("details")}>Back</Button>}
          <Button loading={busy} onPress={() => void submit()}>{next}</Button>
        </>
      }
    >
      {/* Named, so moving to its first field also says which step this is. */}
      <form ref={form} aria-label={title} className={styles.fields} noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {step === "details" ? (
          <TournamentBasicsFields value={basics} onChange={(change) => setBasics((old) => ({ ...old, ...change }))} checked={checked} />
        ) : (
          <>
            {joining ? (
              <div className={styles.pair}>
                <TextField label="First name" required autoComplete="given-name" value={account.firstName} onValueChange={(value) => set({ firstName: value })} error={errors.firstName} />
                <TextField label="Last name" required autoComplete="family-name" value={account.lastName} onValueChange={(value) => set({ lastName: value })} error={errors.lastName} />
              </div>
            ) : null}
            <TextField key={`${step}-email`} label="Email" type="email" required autoComplete="email" value={account.email} onValueChange={(value) => set({ email: value })} error={errors.email} />
            <TextField
              key={`${step}-password`}
              label="Password"
              type="password"
              required
              autoComplete={joining ? "new-password" : "current-password"}
              description={joining ? `At least ${PASSWORD_MIN} characters.` : undefined}
              value={account.password}
              onValueChange={(value) => set({ password: value })}
              error={errors.password}
            />
            <Text variant="body-sm" color="muted">
              {joining ? "Already have an account? " : "New to VolleyXP? "}
              {/* Here, not on the page it links to, so what was entered stays. */}
              <Link href={joining ? "/sign-in" : "/sign-up"} onPress={() => { if (!busy) go(joining ? "sign-in" : "sign-up"); }}>{joining ? "Sign in" : "Create an account"}</Link>
            </Text>
          </>
        )}
        {error ? <Text color="danger"><span role="alert">{error}</span></Text> : null}
        {/* Enter in a field goes on, as the button below does. */}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
