"use client";

import { useState } from "react";
import { Alert, Badge, Button, Card, Dialog, Heading, IconButton, Text, TextField } from "@squilp/react";
import { trpc } from "../../lib/trpc";
import { needsMore, spotsLeft, teamNameProblem, teamStatusTag } from "../../lib/teamStatus";
import { StageMenu } from "../format/StageMenu";
import { InviteLink } from "./InviteLink";
import { Players } from "./Players";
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

/** The signed-in person's own team: the link to send, who is on it, and what they can do about it. */
export function MyTeamPanel({ mine, teamSize, eventStatus, onChanged }: Props) {
  const { team, role, inviteCode } = mine;
  const captain = role === "CAPTAIN";
  const open = eventStatus === "REGISTRATION";
  const canManage = captain && (open || eventStatus === "SEEDING") && team.status !== "WITHDRAWN";
  const missing = spotsLeft(teamSize, team.members.length);
  const inviting = captain && open && missing > 0 && inviteCode !== null;
  const status = teamStatusTag(team.status);

  const [asking, setAsking] = useState<"rename" | "withdraw" | "leave" | null>(null);
  const [said, setSaid] = useState("");
  const done = async () => {
    setAsking(null);
    await onChanged();
  };
  const rename = trpc.registration.rename.useMutation({ onSuccess: done });
  const withdraw = trpc.registration.withdraw.useMutation({ onSuccess: done });
  const leave = trpc.registration.leave.useMutation({ onSuccess: done });
  const rotate = trpc.registration.rotateInvite.useMutation({
    onSuccess: async () => {
      await done();
      setSaid("This is the new link. The old one no longer works.");
    },
  });

  const [name, setName] = useState("");
  const problem = teamNameProblem(name);
  const ask = (what: typeof asking) => {
    setSaid("");
    rename.reset();
    withdraw.reset();
    leave.reset();
    // A generated name isn't one to edit: blank is what keeps it generated.
    setName(team.usesDefaultName ? "" : team.name);
    setAsking(what);
  };
  const saveName = () => {
    const trimmed = name.trim();
    if (!problem && !rename.isPending) rename.mutate({ teamId: team.id, ...(trimmed && { name: trimmed }) });
  };

  const items = [
    ...(canManage ? [{ key: "rename", label: "Rename team", onPress: () => ask("rename") }] : []),
    ...(inviting ? [{ key: "link", label: "Get a new link", onPress: () => { setSaid(""); rotate.mutate({ teamId: team.id }); } }] : []),
    ...(canManage ? [{ key: "withdraw", label: "Withdraw team", danger: true, onPress: () => ask("withdraw") }] : []),
    ...(!captain && open ? [{ key: "leave", label: "Leave team", danger: true, onPress: () => ask("leave") }] : []),
  ];
  const failed = (error: { message: string } | null) => (error ? <div role="alert"><Text variant="body-sm" color="danger">{error.message}</Text></div> : null);
  const cancel = <Button variant="secondary" onPress={() => setAsking(null)}>Cancel</Button>;
  const leaving = asking === "leave";
  const closes = (what: typeof asking) => (opening: boolean) => { if (!opening && asking === what) setAsking(null); };

  return (
    <section aria-label={`Your team, ${team.name}`}>
      <Card>
        <div className={styles.stack}>
          <div className={styles.tight}>
            <div className={styles.title}>
              <Heading level={2} size="sm">{team.name}</Heading>
              {items.length > 0 ? <StageMenu label="Manage your team" trigger={<IconButton icon="more" label="Manage your team" variant="tertiary" size="sm" />} items={items} /> : null}
            </div>
            <div className={styles.row}>
              <Badge tone={status.tone} size="sm">{status.label}</Badge>
              <Text as="span" variant="body-sm" color="muted">{missing > 0 ? needsMore(missing) : "Your team is full"}</Text>
            </div>
          </div>

          {team.status === "WAITLISTED" ? <Alert>The event is full, so your team is on the waitlist. It moves up if a place opens.</Alert> : null}
          {inviting ? <InviteLink key={inviteCode} code={inviteCode} /> : null}
          <div role="status" className={said ? undefined : styles.spoken}><Text variant="body-sm" color="muted">{said}</Text></div>
          {failed(rotate.error)}
          <Players players={team.members.map((m) => ({ key: m.user.id, name: m.user.name, captain: m.role === "CAPTAIN" }))} />
        </div>
      </Card>

      <Dialog
        title="Rename team"
        open={asking === "rename"}
        onOpenChange={closes("rename")}
        actions={<>{cancel}<Button loading={rename.isPending} onPress={saveName}>Save name</Button></>}
      >
        <form className={styles.stack} noValidate onSubmit={(e) => { e.preventDefault(); saveName(); }}>
          <TextField label="Team name" description="Leave it blank and your team is named after your last names, like Kim/Lopez." value={name} onValueChange={setName} error={problem} />
          {failed(rename.error)}
          <button type="submit" hidden />
        </form>
      </Dialog>
      <Dialog
        role="alertdialog"
        title={`${leaving ? "Leave" : "Withdraw"} ${team.name}?`}
        description={leaving ? "You can join another team or register your own." : "The team loses its place, and everyone on it can register again."}
        open={asking === "withdraw" || leaving}
        onOpenChange={closes(asking)}
        actions={
          <>
            {cancel}
            {leaving ? <Button variant="danger" loading={leave.isPending} onPress={() => leave.mutate({ teamId: team.id })}>Leave team</Button> : <Button variant="danger" loading={withdraw.isPending} onPress={() => withdraw.mutate({ teamId: team.id })}>Withdraw team</Button>}
          </>
        }
      >
        {failed(withdraw.error ?? leave.error)}
      </Dialog>
    </section>
  );
}
