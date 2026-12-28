"use client";

import { useState } from "react";
import { Badge, Button, Text, TextField } from "@squilp/react";
import { trpc } from "../../lib/trpc";
import { needsMore, spotsLeft, teamNameProblem, teamStatusTag } from "../../lib/teamStatus";
import { ConfirmAction } from "./ConfirmAction";
import { InviteLink } from "./InviteLink";
import styles from "./registration.module.css";

export interface MyTeam {
  role: "CAPTAIN" | "PLAYER";
  inviteCode: string | null;
  team: {
    id: string;
    name: string;
    status: string;
    usesDefaultName: boolean;
    members: { role: "CAPTAIN" | "PLAYER"; user: { id: string; name: string } }[];
  };
}

interface Props {
  mine: MyTeam;
  teamSize: number;
  eventStatus: string;
  /** Called after any change, so the caller can refetch. */
  onChanged: () => Promise<unknown> | void;
}

/** The signed-in person's own team: roster, invite link, and what they can do about it. */
export function MyTeamPanel({ mine, teamSize, eventStatus, onChanged }: Props) {
  const { team, role, inviteCode } = mine;
  const captain = role === "CAPTAIN";
  const open = eventStatus === "REGISTRATION";
  const beforeBracket = open || eventStatus === "SEEDING";
  const missing = spotsLeft(teamSize, team.members.length);
  const status = teamStatusTag(team.status);

  const done = async () => { await onChanged(); };
  const rename = trpc.registration.rename.useMutation({ onSuccess: done });
  const withdraw = trpc.registration.withdraw.useMutation({ onSuccess: done });
  const leave = trpc.registration.leave.useMutation({ onSuccess: done });
  const rotate = trpc.registration.rotateInvite.useMutation({ onSuccess: done });
  const error = rename.error ?? withdraw.error ?? leave.error ?? rotate.error;

  // A generated name shows as a placeholder, so saving a blank box keeps it generated.
  const [name, setName] = useState(team.usesDefaultName ? "" : team.name);

  const problem = teamNameProblem(name);
  return (
    <div className={styles.stack}>
      <div className={styles.row}>
        <Text variant="label-lg">{team.name}</Text>
        <Badge tone={status.tone} size="sm">{status.label}</Badge>
      </div>

      {team.status === "WAITLISTED" ? <Text variant="body-sm">The event is full, so your team is on the waitlist. It moves up if a place opens.</Text> : null}

      <ul aria-label="Players" className={styles.players}>
        {team.members.map((m) => (
          <li key={m.user.id} className={styles.row}>
            <Text as="span">{m.user.name}</Text>
            {m.role === "CAPTAIN" ? <Badge size="sm">Captain</Badge> : null}
          </li>
        ))}
      </ul>
      <Text variant="body-sm" color="muted">{missing > 0 ? `${needsMore(missing)}.` : "Your team is full."}</Text>

      {captain && open && missing > 0 && inviteCode ? (
        <InviteLink code={inviteCode} rotating={rotate.isPending} onRotate={() => rotate.mutate({ teamId: team.id })} />
      ) : null}

      {captain && beforeBracket && team.status !== "WITHDRAWN" ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = name.trim();
            if (trimmed && !problem) rename.mutate({ teamId: team.id, name: trimmed });
          }}
          className={styles.stack}
        >
          <TextField
            label="Team name"
            description={team.usesDefaultName ? "Named after your last names for now. Type a name to change it." : undefined}
            placeholder={team.usesDefaultName ? team.name : undefined}
            value={name}
            onValueChange={setName}
            error={problem}
          />
          <div className={styles.row}>
            <Button type="submit" variant="secondary" size="sm" loading={rename.isPending} disabled={!name.trim()}>Save name</Button>
            {!team.usesDefaultName ? (
              <Button variant="secondary" size="sm" onPress={() => rename.mutate({ teamId: team.id }, { onSuccess: () => setName("") })}>Use the generated name</Button>
            ) : null}
          </div>
        </form>
      ) : null}

      {captain && beforeBracket && team.status !== "WITHDRAWN" ? (
        <ConfirmAction label="Withdraw team" prompt="Withdraw this team? Everyone on it can register again." confirmLabel="Withdraw" pending={withdraw.isPending} onConfirm={() => withdraw.mutate({ teamId: team.id })} />
      ) : null}
      {!captain && open ? (
        <ConfirmAction label="Leave team" prompt="Leave this team? You can join another or register your own." confirmLabel="Leave" pending={leave.isPending} onConfirm={() => leave.mutate({ teamId: team.id })} />
      ) : null}

      {error ? <div role="alert"><Text variant="body-sm" color="danger">{error.message}</Text></div> : null}
    </div>
  );
}
