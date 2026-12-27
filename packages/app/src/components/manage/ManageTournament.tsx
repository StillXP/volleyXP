"use client";

import { createContext, useContext, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Heading, Link, Text } from "@squilp/react";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../server/root";
import { trpc } from "../../lib/trpc";
import { dayRange } from "../../lib/days";
import { tournamentBadge } from "../../lib/eventSummary";
import { useDocumentTitle } from "../../lib/useDocumentTitle";
import { useSavedEdits, type Edit, type SaveState } from "../../lib/useSavedEdits";
import { ManageFrame } from "../ManageFrame";
import { NewTournamentDialog } from "./NewTournamentDialog";
import styles from "./manage.module.css";

export type ManagedTournament = inferRouterOutputs<AppRouter>["tournament"]["getManaged"];

interface Managed {
  tournament: ManagedTournament;
  /** Saves an edit now, and lets Undo take it back. Resolves to whether it was saved. */
  save: (edit: Edit) => Promise<boolean>;
  state: SaveState;
}

const ManagedContext = createContext<Managed | null>(null);
export const useManaged = () => {
  const managed = useContext(ManagedContext);
  if (!managed) throw new Error("useManaged is for pages inside ManageTournament");
  return managed;
};

// Sections join as they are built.
const sections = [
  { key: "home", label: "Tournament Home", icon: "favorite" },
  { key: "events", label: "Events", icon: "date" },
  { key: "courts", label: "Courts", icon: "location" },
  { key: "streams", label: "Live Streams", icon: "stream" },
] as const;

/** The frame around one tournament's sections: it loads the tournament, saves edits and undoes them. */
export function ManageTournament({ id, children }: { id: string; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const utils = trpc.useUtils();
  const { data: tournament, error, isLoading } = trpc.tournament.getManaged.useQuery({ id }, { retry: false });
  const edits = useSavedEdits(() => Promise.all([utils.tournament.getManaged.invalidate({ id }), utils.tournament.getById.invalidate({ id })]));
  const [creating, setCreating] = useState(false);
  const section = sections.find((s) => pathname.endsWith(`/manage/${s.key}`)) ?? sections[0];
  useDocumentTitle(tournament && `${section.label} · ${tournament.name}`);

  if (!tournament) {
    if (isLoading) return <div className={styles.message}><Text color="muted">Loading tournament…</Text></div>;
    const signedOut = error?.data?.code === "UNAUTHORIZED";
    const missing = error?.data?.code === "NOT_FOUND";
    return (
      <div className={styles.message}>
        <Heading level={1} size="md">{signedOut ? "Sign in to manage this tournament" : missing ? "Tournament not found" : "This tournament couldn't be loaded"}</Heading>
        <Text color="muted">
          {signedOut ? "Only its organizer can open this page." : missing ? "It may have been deleted, or belong to someone else." : "Check your connection and try again."}
        </Text>
        <p>{signedOut ? <Link href="/sign-in" onPress={() => router.push("/sign-in")}>Sign in</Link> : <Link href="/dashboard" onPress={() => router.push("/dashboard")}>Go to your tournaments</Link>}</p>
      </div>
    );
  }

  const href = (key: string) => `/tournament/${id}/manage/${key}`;
  const when = tournament.startDate ? dayRange(tournament.startDate, tournament.endDate) : "No dates yet";
  return (
    <ManagedContext.Provider value={{ tournament, save: edits.save, state: edits.state }}>
      <ManageFrame
        tournament={{ name: tournament.name, host: tournament.host }}
        title={tournament.name}
        overline={[when, tournament.venue?.name].filter(Boolean).join(" · ")}
        status={tournamentBadge(tournament.status)}
        sections={sections.map((s) => ({ ...s, href: href(s.key), onPress: () => router.push(href(s.key)) }))}
        section={section.key}
        onBack={() => router.push("/dashboard")}
        note={edits.state === "failed" ? "" : edits.message}
        actions={[
          { key: "undo", label: "Undo", onPress: () => void edits.undo(), disabled: !edits.canUndo || edits.state === "saving" },
          { key: "new", label: "New tournament", onPress: () => setCreating(true) },
        ]}
      >
        {edits.state === "failed" ? <div className={styles.failed}><Text color="danger"><span role="alert">{edits.message}</span></Text></div> : null}
        {children}
      </ManageFrame>
      <NewTournamentDialog open={creating} onOpenChange={setCreating} />
    </ManagedContext.Provider>
  );
}
