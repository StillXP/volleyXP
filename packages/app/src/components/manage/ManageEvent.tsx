"use client";

import { createContext, useContext } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Text } from "@squilp/react";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../server/root";
import { trpc } from "../../lib/trpc";
import { eventBadge } from "../../lib/eventSummary";
import { planFormat, usualTeams } from "../../lib/formatPlan";
import { useDocumentTitle } from "../../lib/useDocumentTitle";
import { useSavedEdits, type Edit, type SaveState } from "../../lib/useSavedEdits";
import { ManageFrame } from "../ManageFrame";
import { Unavailable } from "./Unavailable";
import styles from "./manage.module.css";

export type ManagedEvent = inferRouterOutputs<AppRouter>["event"]["getManaged"];

interface Managed {
  event: ManagedEvent;
  save: (edit: Edit) => Promise<boolean>;
  /** Says something beside the title, such as why a change can't be made. */
  say: (text: string) => void;
  state: SaveState;
}

const ManagedContext = createContext<Managed | null>(null);
export const useManagedEvent = () => {
  const managed = useContext(ManagedContext);
  if (!managed) throw new Error("useManagedEvent is for pages inside ManageEvent");
  return managed;
};

const sections = [
  { key: "format", label: "Format", icon: "bracket" },
  { key: "registration", label: "Registration", icon: "team" },
  { key: "prizes", label: "Prizes", icon: "prize" },
  { key: "details", label: "Details", icon: "info" },
] as const;

/** The frame around one event's sections: it loads the event, saves edits and undoes them. */
export function ManageEvent({ id, children }: { id: string; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const utils = trpc.useUtils();
  const { data: event, error, isLoading } = trpc.event.getManaged.useQuery({ id }, { retry: false });
  const edits = useSavedEdits(() =>
    Promise.all([
      utils.event.getManaged.invalidate({ id }),
      utils.event.getById.invalidate({ id }),
      utils.event.getFormat.invalidate({ eventId: id }),
      utils.event.getProgress.invalidate({ eventId: id }),
      utils.team.getByEvent.invalidate({ eventId: id }),
      utils.tournament.getManaged.invalidate(),
      utils.template.listMine.invalidate(),
      utils.stage.getManaged.invalidate(),
      utils.stage.incoming.invalidate(),
    ])
  );
  const setPublished = trpc.event.setPublished.useMutation();
  const setRegistration = trpc.event.setRegistration.useMutation();
  // A stage's page is part of Format: /manage/format/its-id
  const [part, stageId] = pathname.split("/manage/")[1]?.split("/") ?? [];
  const section = sections.find((s) => s.key === part) ?? sections[0];
  useDocumentTitle(event && `${section.label} · ${event.name}`);

  if (!event) return <Unavailable what="event" code={isLoading ? undefined : (error?.data?.code ?? "UNKNOWN")} />;

  const href = (key: string) => `/event/${id}/manage/${key}`;
  const events = `/tournament/${event.tournament.id}/manage/events`;
  const open = event.status === "REGISTRATION";
  const first = event.stages[0];
  const canOpen = !event.locked && (open || event.status === "PUBLISHED" || event.status === "SEEDING");
  // Neither publishing nor registration joins Undo: each has its own way back.
  const publish = (published: boolean) =>
    void edits.save({ what: "the event", save: () => setPublished.mutateAsync({ id, published }), said: published ? "Published. Anyone can see it now." : "Unpublished. Only you can see it." });
  /** Opens registration once the format could be played, or says what is missing. */
  const openRegistration = async () => {
    const problem = await utils.event.getFormat.fetch({ eventId: id }, { staleTime: 0 }).then(({ stages, entryCap }) => {
      if (stages.length === 0) return "Choose the first stage before you open registration.";
      const plans = planFormat(stages, entryCap ?? usualTeams);
      const wrong = stages.find((s) => plans.get(s.key)!.warning);
      return wrong && `Fix ${wrong.name} before you open registration: ${plans.get(wrong.key)!.warning!.toLowerCase()}.`;
    }, () => "The format couldn’t be checked. Check your connection and try again.");
    if (!problem) return edits.save({ what: "registration", save: () => setRegistration.mutateAsync({ id, open: true }) });
    if (section.key !== "format") router.push(href("format"));
    edits.say(problem);
  };
  return (
    <ManagedContext.Provider value={{ event, save: edits.save, say: edits.say, state: edits.state }}>
      <ManageFrame
        tournament={{ name: event.tournament.name, host: event.tournament.host, image: event.tournament.image }}
        title={event.name}
        overline={event.tournament.name}
        overlineLink={{ href: events, onPress: () => router.push(events) }}
        status={eventBadge(event)}
        sections={[
          { key: "events", label: "All events", icon: "back", href: events, onPress: () => router.push(events), wideOnly: true },
          ...sections.map((s) => ({ ...s, href: href(s.key), onPress: () => router.push(href(s.key)) })),
        ]}
        section={section.key}
        fill={section.key === "format" && !stageId}
        onBack={() => router.push(stageId ? href("format") : events)}
        note={edits.state === "failed" ? "" : edits.message}
        actions={[
          { key: "undo", label: "Undo", onPress: () => void edits.undo(), disabled: !edits.canUndo || edits.state === "saving" },
          ...(first && !event.locked && stageId !== first.id ? [{ key: "start", label: "Start event", more: event.status !== "SEEDING", onPress: () => router.push(`${href("format")}/${first.id}`) }] : []),
          ...(event.status === "PUBLISHED" ? [{ key: "unpublish", label: "Unpublish", more: true, disabled: edits.state === "saving", onPress: () => publish(false) }] : []),
          { key: "page", label: "View event page", more: true, onPress: () => router.push(`/event/${id}`) },
        ]}
        primaryAction={event.status === "DRAFT" ? { key: "publish", label: "Publish", disabled: edits.state === "saving", onPress: () => publish(true) } : canOpen ? {
          key: "registration",
          label: open ? "Close registration" : "Open registration",
          disabled: edits.state === "saving",
          onPress: () => void (open ? edits.save({ what: "registration", save: () => setRegistration.mutateAsync({ id, open: false }) }) : openRegistration()),
        } : undefined}
      >
        {edits.state === "failed" ? <div className={styles.failed}><Text color="danger"><span role="alert">{edits.message}</span></Text></div> : null}
        {children}
      </ManageFrame>
    </ManagedContext.Provider>
  );
}
