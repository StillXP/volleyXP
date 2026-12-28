"use client";

import { useRef, useState } from "react";
import { Badge, Button, DataTable, Dialog, Divider, Heading, SearchField, Select, Text, TextField } from "@squilp/react";
import textStyles from "@squilp/tokens/text-styles.module.css";
import { ordinal } from "@volleyxp/core";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../server/root";
import { trpc } from "../../lib/trpc";
import { maxTeams, teamLimit, teamSizeOptions } from "../../lib/eventChoices";
import { registrationPollInterval } from "../../lib/pollInterval";
import { useDraft } from "../../lib/useDraft";
import { useManagedEvent } from "./ManageEvent";
import styles from "./manage.module.css";
import own from "./event.module.css";

type Team = inferRouterOutputs<AppRouter>["team"]["getByEvent"][number];
interface Row {
  id: string;
  /** The seed, or the place in line. */
  place: number;
  name: string;
  players: string;
  joined: string;
}

const signedUp = (date: string | Date) => new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric" });

function rosterOf(team: Team, size: number) {
  if (team.members.length === 0) return "No players listed";
  const names = team.members.map((m) => m.user.name).join(", ");
  return team.members.length < size ? `${names} (${team.members.length} of ${size})` : names;
}

/** What removing teams will do, for the dialog that asks first. */
export function removalEffect({ waitlist, count, open, waiting }: { waitlist: boolean; count: number; open: boolean; waiting: string[] }) {
  const many = count > 1;
  if (waitlist) return `${many ? "The teams lose their places" : "The team loses its place"} in line, and any behind move up.`;
  const up = Math.min(count, waiting.length);
  if (up > 0) return `${up > 1 ? `The first ${up} teams on the waitlist move` : `${waiting[0]} moves`} up from the waitlist, seeded last.`;
  return open ? `${many ? "Their spots open" : "Their spot opens"} up for other teams, and the teams below move up in the seeding.` : "The teams below move up in the seeding.";
}

/** Who has signed up, in seed order, and who is waiting for a place. */
export function EventRegistration() {
  const { event: e, save } = useManagedEvent();
  const { data: teams } = trpc.team.getByEvent.useQuery({ eventId: e.id }, { refetchInterval: registrationPollInterval(e.status) });
  const update = trpc.event.update.useMutation();
  const removeTeams = trpc.team.remove.useMutation();
  const addTeam = trpc.team.create.useMutation();
  const deleteTeam = trpc.team.delete.useMutation();
  const [newTeam, setNewTeam] = useState<string | null>(null);
  const [newChecked, setNewChecked] = useState(false);
  const moveSeed = trpc.team.moveSeed.useMutation();
  const [limit, setLimit] = useDraft(e.entryCap === null ? "" : String(e.entryCap));
  const [query, setQuery] = useState("");
  const [seeding, setSeeding] = useState(false);
  const [picked, setPicked] = useState<{ teams: string[]; waitlist: string[] }>({ teams: [], waitlist: [] });
  const [asking, setAsking] = useState<"teams" | "waitlist" | null>(null);
  const titles = { teams: useRef<HTMLHeadingElement>(null), waitlist: useRef<HTMLHeadingElement>(null) };

  const row = (team: Team, i: number): Row => ({ id: team.id, place: i + 1, name: team.name, players: rosterOf(team, e.teamSize), joined: new Date(team.createdAt).toISOString() });
  const all = teams ?? [];
  const lists = {
    // Seeds as they stand, whether or not anyone has set one.
    teams: all.filter((t) => t.status === "REGISTERED" || t.status === "CHECKED_IN").map(row),
    waitlist: all.filter((t) => t.status === "WAITLISTED").sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()).map(row),
  };
  const signed = lists.teams.length;
  const open = e.status === "REGISTRATION";
  const full = e.entryCap !== null && signed >= e.entryCap;
  const chosen = (which: "teams" | "waitlist") => picked[which].filter((id) => lists[which].some((t) => t.id === id));

  const state = e.locked ? { label: "Closed", tone: "neutral" as const, note: "Matches have been made, so sign-up is closed." }
    : open && full ? { label: "Full", tone: "neutral" as const, note: "The event is full, so new teams join the waitlist." }
    : open ? { label: "Open", tone: "success" as const, note: "Teams can sign up now." }
    : e.status === "DRAFT" ? { label: "Not open yet", tone: "neutral" as const, note: "Only you can see this event. Publish it first, then open registration when you’re ready." }
    : e.status === "PUBLISHED" ? { label: "Not open yet", tone: "neutral" as const, note: "People can see this event. Teams can sign up once you open registration." }
    : { label: "Closed", tone: "neutral" as const, note: "Teams can’t sign up now." };

  const limitError = limit.trim() === "" && e.entryCap === null ? undefined
    : teamLimit(limit) === null ? `Enter a whole number from 2 to ${maxTeams}.`
    : teamLimit(limit)! < signed && teamLimit(limit) !== e.entryCap ? `${signed} teams have signed up, so enter ${signed} or more.` : undefined;
  const saveLimit = () => {
    const next = teamLimit(limit);
    if (limitError || next === null || next === e.entryCap) return;
    void save({ what: "the team limit", save: () => update.mutateAsync({ id: e.id, entryCap: next }), undo: () => update.mutateAsync({ id: e.id, entryCap: e.entryCap }) });
  };

  const remove = async () => {
    if (!asking) return;
    const which = asking;
    const teamIds = chosen(which);
    setAsking(null);
    setPicked({ ...picked, [which]: [] });
    // Its players and invite link go too, so this can't be undone.
    await save({ what: "the teams", save: () => removeTeams.mutateAsync({ eventId: e.id, teamIds }) });
    (titles[which].current ?? titles.teams.current)?.focus();
  };

  const closeNew = () => { setNewTeam(null); setNewChecked(false); };
  const add = () => {
    const name = newTeam?.trim();
    setNewChecked(true);
    if (!name) return;
    let id: string | undefined;
    closeNew();
    void save({
      what: name,
      save: async () => { ({ id } = await addTeam.mutateAsync({ eventId: e.id, name })); },
      undo: () => deleteTeam.mutateAsync({ id: id! }),
    });
  };
  const addButton = <Button variant="secondary" onPress={() => setNewTeam("")}>Add team</Button>;

  const columns = (which: "teams" | "waitlist") => [
    {
      key: "place", header: which === "teams" ? "Seed" : "Place", sortable: true, value: (r: Row) => r.place,
      cell: (r: Row) => which === "waitlist" ? <span className={own.place}>{ordinal(r.place)}</span> : seeding ? (
        <SeedField row={r} last={signed} onMove={(seed) => void save({ what: `${r.name}'s seed`, save: () => moveSeed.mutateAsync({ id: r.id, seed }), undo: () => moveSeed.mutateAsync({ id: r.id, seed: r.place }) })} />
      ) : <span className={e.locked ? undefined : own.place}>{r.place}</span>,
    },
    { key: "name", header: "Team", sortable: true, rowHeader: true },
    { key: "players", header: "Players" },
    { key: "joined", header: which === "teams" ? "Signed up" : "Joined", sortable: true, align: "end" as const, cell: (r: Row) => signedUp(r.joined) },
  ];
  const table = (which: "teams" | "waitlist") => (
    <DataTable
      caption={which === "teams" ? "Teams" : "Waitlist"} hideCaption
      columns={columns(which)} rows={lists[which]} rowKey={(r) => r.id} query={query}
      defaultSort={{ key: "place", direction: "ascending" }}
      selectable={!e.locked && !(which === "teams" && seeding)} selected={chosen(which)} onSelectedChange={(ids) => setPicked({ ...picked, [which]: ids })}
    />
  );
  const removeButton = (which: "teams" | "waitlist") => {
    const n = chosen(which).length;
    return <Button variant="secondary" disabled={n === 0} onPress={() => setAsking(which)}>{n > 1 ? `Remove ${n} teams` : "Remove team"}</Button>;
  };

  const leaving = asking ? lists[asking].filter((t) => chosen(asking).includes(t.id)) : [];
  return (
    <div className={styles.wide}>
      <div className={styles.heading}>
        <div className={styles.eventTitle}>
          <Heading level={2} size="sm">Registration</Heading>
          <Badge size="sm" tone={state.tone} showIcon={false}>{state.label}</Badge>
        </div>
        <Text color="muted" variant="body-sm">{state.note}</Text>
      </div>
      <div className={styles.page}>
        <div className={styles.pair}>
          <Select label="Players per team" value={String(e.teamSize)} options={teamSizeOptions(e.teamSize)} disabled={e.locked}
            onValueChange={(size) => void save({ what: "the team size", save: () => update.mutateAsync({ id: e.id, teamSize: Number(size) }), undo: () => update.mutateAsync({ id: e.id, teamSize: e.teamSize }) })} />
          <TextField label="Most teams" type="number" value={limit} onValueChange={setLimit} onBlur={saveLimit} error={limitError} disabled={e.locked} />
        </div>
        <Divider />
      </div>

      <div className={styles.fields}>
        <div>
          <h3 ref={titles.teams} tabIndex={-1} className={textStyles["label-lg"]}>Teams</h3>
          <Text color="muted" variant="body-sm">{teams ? (e.entryCap === null ? `${signed} signed up.` : `${signed} of ${e.entryCap} signed up.`) : "Loading teams…"}</Text>
        </div>
        {teams && signed === 0 ? (
          <>
            <Text color="muted" variant="body-sm">Teams show here as they sign up.</Text>
            {e.locked ? null : <div>{addButton}</div>}
          </>
        ) : null}
        {signed > 0 ? (
          <>
            <div className={own.tools}>
              <SearchField label="Find a team" value={query} onValueChange={setQuery} />
              {e.locked ? null : (
                <div className={own.actions}>
                  {seeding ? <Button onPress={() => setSeeding(false)}>Done</Button> : <>{removeButton("teams")}<Button variant="secondary" onPress={() => setSeeding(true)}>Edit seeds</Button>{addButton}</>}
                </div>
              )}
            </div>
            {seeding && !e.locked ? <Text color="muted" variant="body-sm">Type a seed to move a team. The teams between shift by one.</Text> : null}
            {table("teams")}
          </>
        ) : null}
      </div>

      {!e.locked && (lists.waitlist.length > 0 || (open && full)) ? (
        <div className={styles.fields}>
          <div className={styles.titleRow}>
            <div>
              <h3 ref={titles.waitlist} tabIndex={-1} className={textStyles["label-lg"]}>Waitlist</h3>
              <Text color="muted" variant="body-sm">
                {lists.waitlist.length === 0 ? "The event is full. New teams join the waitlist."
                  : `${lists.waitlist.length} ${lists.waitlist.length === 1 ? "team is" : "teams are"} waiting. The first in line moves up when a spot opens or you raise the limit.`}
              </Text>
            </div>
            {lists.waitlist.length > 0 ? removeButton("waitlist") : null}
          </div>
          {lists.waitlist.length > 0 ? table("waitlist") : null}
        </div>
      ) : null}

      {newTeam === null ? null : (
        <Dialog
          title="Add team"
          description={full ? "The event is full, so it joins the waitlist." : "For walk-ups and teams that won’t sign up themselves. It’s seeded last."}
          open
          onOpenChange={(next) => { if (!next) closeNew(); }}
          actions={
            <>
              <Button variant="secondary" onPress={closeNew}>Cancel</Button>
              <Button onPress={add}>Add team</Button>
            </>
          }
        >
          <form noValidate onSubmit={(ev) => { ev.preventDefault(); add(); }}>
            <TextField label="Team name" required value={newTeam} onValueChange={(name) => setNewTeam(name.slice(0, 60))} error={newChecked && !newTeam.trim() ? "Enter a name." : undefined} />
          </form>
        </Dialog>
      )}

      <Dialog
        role="alertdialog"
        title={leaving.length > 1 ? `Remove ${leaving.length} teams?` : `Remove ${leaving[0]?.name ?? "team"}?`}
        description={`${removalEffect({ waitlist: asking === "waitlist", count: leaving.length, open, waiting: lists.waitlist.map((t) => t.name) })} This can’t be undone.`}
        open={leaving.length > 0}
        onOpenChange={(next) => { if (!next) setAsking(null); }}
        actions={
          <>
            <Button variant="secondary" onPress={() => setAsking(null)}>Cancel</Button>
            <Button variant="danger" onPress={() => void remove()}>{leaving.length > 1 ? "Remove teams" : "Remove team"}</Button>
          </>
        }
      >
        {leaving.length > 1 ? <Text variant="body-sm">{leaving.map((t) => t.name).join(", ")}</Text> : null}
      </Dialog>
    </div>
  );
}

/** A team's seed to type over. It moves when you press Enter or leave the box. */
function SeedField({ row, last, onMove }: { row: Row; last: number; onMove: (seed: number) => void }) {
  const [seed, setSeed] = useDraft(String(row.place));
  const typed = seed.trim();
  const ok = /^\d+$/.test(typed) && Number(typed) >= 1 && Number(typed) <= last;
  const move = () => { if (ok && Number(typed) !== row.place) onMove(Number(typed)); };
  return (
    <form className={own.seed} noValidate onSubmit={(e) => { e.preventDefault(); move(); }}>
      <TextField label={`Seed for ${row.name}`} hideLabel type="number" size="sm" value={seed} onValueChange={setSeed} onBlur={move} error={ok ? undefined : `Enter 1 to ${last}.`} />
    </form>
  );
}
