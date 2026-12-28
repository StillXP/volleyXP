"use client";

import { useState } from "react";
import { Button, Text, TextField } from "@squilp/react";
import { trpc } from "../../lib/trpc";
import { teamNameProblem } from "../../lib/teamStatus";
import { AccountDialog } from "../account/AccountDialog";
import styles from "./registration.module.css";

interface Props {
  eventId: string;
  eventName: string;
  signedIn: boolean;
  /** Called with true while someone is making an account to register, and false once that is over. */
  onStarting: (starting: boolean) => void;
  /** Called after the team is registered, so the caller can refetch. */
  onChanged: () => Promise<unknown> | void;
}

/** Starts a team. The name is optional: a blank one becomes the members' last names. */
export function RegisterTeamForm({ eventId, eventName, signedIn, onStarting, onChanged }: Props) {
  const [name, setName] = useState("");
  const [asking, setAsking] = useState(false);
  const register = trpc.registration.register.useMutation();
  const problem = teamNameProblem(name);
  const ask = (open: boolean) => {
    setAsking(open);
    onStarting(open);
  };
  const save = async () => {
    const trimmed = name.trim();
    try {
      await register.mutateAsync({ eventId, ...(trimmed && { name: trimmed }) });
      setName("");
    } catch {
      // register.error says why, below. Someone who signed in may have a team already, which refetching shows.
    }
    await onChanged();
  };

  return (
    <>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (problem || register.isPending) return;
          if (signedIn) void save();
          else ask(true);
        }}
        className={styles.stack}
      >
        <TextField label="Team name (optional)" description="Leave it blank and your team is named after your last names, like Kim/Lopez." value={name} onValueChange={setName} error={problem} />
        {register.error ? <div role="alert"><Text variant="body-sm" color="danger">{register.error.message}</Text></div> : null}
        <div><Button type="submit" loading={register.isPending}>Register team</Button></div>
      </form>
      <AccountDialog
        open={asking}
        onOpenChange={ask}
        title={`Register for ${eventName}`}
        why={{ create: "Create an account to hold your team’s place.", signIn: "Sign in to hold your team’s place." }}
        action={{ create: "Register team", signIn: "Register team" }}
        onSignedIn={save}
      />
    </>
  );
}
