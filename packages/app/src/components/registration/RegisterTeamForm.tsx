"use client";

import { useState } from "react";
import { Button, Text, TextField } from "@squilp/react";
import { trpc } from "../../lib/trpc";
import { teamNameProblem } from "../../lib/teamStatus";
import styles from "./registration.module.css";

interface Props {
  eventId: string;
  /** Called after the team is registered, so the caller can refetch. */
  onChanged: () => Promise<unknown> | void;
}

/** Starts a team. The name is optional: a blank one becomes the members' last names. */
export function RegisterTeamForm({ eventId, onChanged }: Props) {
  const [name, setName] = useState("");
  const register = trpc.registration.register.useMutation({
    onSuccess: async () => {
      setName("");
      await onChanged();
    },
  });
  const problem = teamNameProblem(name);

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const trimmed = name.trim();
        if (!problem && !register.isPending) register.mutate({ eventId, ...(trimmed && { name: trimmed }) });
      }}
      className={styles.stack}
    >
      <TextField label="Team name (optional)" description="Leave it blank and your team is named after your last names, like Kim/Lopez." value={name} onValueChange={setName} error={problem} />
      {register.error ? <div role="alert"><Text variant="body-sm" color="danger">{register.error.message}</Text></div> : null}
      <div><Button type="submit" loading={register.isPending}>Register team</Button></div>
    </form>
  );
}
