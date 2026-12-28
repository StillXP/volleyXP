"use client";

import { useMemo } from "react";
import NextLink from "next/link";
import { useParams } from "next/navigation";
import { Link, Tag } from "@lockin/react";
import { cssVars } from "@lockin/tokens";
import { Bracket } from "@volleyxp/react";
import { trpc } from "../../../lib/trpc";
import { authClient } from "../../../lib/auth-client";
import { toBracketView } from "../../../lib/bracketView";
import { teamSizeName } from "../../../lib/eventSummary";
import { matchPollInterval, registrationPollInterval } from "../../../lib/pollInterval";
import { useDocumentTitle } from "../../../lib/useDocumentTitle";
import { Page, section, heading, muted } from "../../../components/PageShell";
import { RegistrationPanel } from "../../../components/registration/RegistrationPanel";
import { TeamsList } from "../../../components/registration/TeamsList";

export default function EventPage() {
  const { id } = useParams<{ id: string }>();
  const utils = trpc.useUtils();
  const { data: session } = authClient.useSession();

  const eventQuery = trpc.event.getById.useQuery({ id }, { refetchInterval: (query) => registrationPollInterval(query.state.data?.status) });
  const event = eventQuery.data;
  const bracketStage = event?.stages.find((s) => s.type === "SINGLE_ELIM" || s.type === "DOUBLE_ELIM");
  const isOwner = !!session && !!event && session.user.id === event.tournament.ownerId;
  useDocumentTitle(event ? `${event.name} · ${event.tournament.name}` : eventQuery.isLoading ? "Loading event" : "Event not found");

  // Teams refresh while registration is open, so the list fills in as teams sign up.
  const teamsQuery = trpc.team.getByEvent.useQuery({ eventId: id }, { refetchInterval: registrationPollInterval(event?.status) });
  // Scores change while people watch, so the bracket refreshes itself (see matchPollInterval).
  const matchesQuery = trpc.match.getByStage.useQuery(
    { stageId: bracketStage?.id ?? "" },
    { enabled: !!bracketStage, refetchInterval: (query) => matchPollInterval(query.state.data) }
  );
  // An event has its stages before anyone signs up, so what matters is whether the bracket has matches.
  const started = event?.status === "IN_PROGRESS" || event?.status === "COMPLETED";
  const showBracket = !!bracketStage && (matchesQuery.data ? matchesQuery.data.length > 0 : started);
  const anyLive = !!matchesQuery.data?.some((m) => m.status === "IN_PROGRESS");
  const view = useMemo(() => toBracketView(matchesQuery.data ?? []), [matchesQuery.data]);
  const refresh = () =>
    Promise.all([
      utils.event.getById.invalidate({ id }),
      utils.team.getByEvent.invalidate({ eventId: id }),
      utils.registration.mine.invalidate({ eventId: id }),
      utils.match.getByStage.invalidate(),
    ]);

  if (eventQuery.isLoading) {
    return <Page><p style={muted}>Loading event…</p></Page>;
  }
  if (!event) {
    return <Page><h1 style={heading}>Event not found</h1><p style={muted}>It may have been deleted, or the link is wrong.</p></Page>;
  }

  const teams = teamsQuery.data ?? [];
  const playing = teams.filter((t) => t.status === "REGISTERED" || t.status === "CHECKED_IN");
  const bracketFormat = bracketStage?.type === "DOUBLE_ELIM" ? "double" : "single";

  return (
    <Page wide={showBracket}>
      <p style={{ font: cssVars.typography.body.sm, color: cssVars.color.text.secondary }}>
        {isOwner ? <Link as={NextLink} href="/dashboard">Dashboard</Link> : null}
        {isOwner ? " / " : null}
        <Link as={NextLink} href={`/tournament/${event.tournament.id}`}>{event.tournament.name}</Link>
        {isOwner ? <> · <Link as={NextLink} href={`/event/${event.id}/manage/format`}>Manage this event</Link></> : null}
      </p>
      <h1 style={{ font: cssVars.typography.heading.lg, color: cssVars.color.text.primary, marginTop: cssVars.space.xs }}>{event.name}</h1>
      <div style={{ display: "flex", gap: cssVars.space.xs, flexWrap: "wrap", marginTop: cssVars.space.sm }}>
        <Tag tone="neutral" size="sm">Best of {event.bestOf}</Tag>
        <Tag tone="neutral" size="sm">{teamSizeName(event.teamSize)}</Tag>
        <Tag tone="neutral" size="sm">{playing.length} team{playing.length === 1 ? "" : "s"}</Tag>
        {bracketStage ? <Tag tone="brand" size="sm">{bracketFormat === "double" ? "Double" : "Single"} elimination</Tag> : null}
        {event.status === "REGISTRATION" ? <Tag tone="info" size="sm">Registration open</Tag> : null}
        {event.status === "SEEDING" ? <Tag tone="neutral" size="sm">Registration closed</Tag> : null}
      </div>

      {event.status === "DRAFT" ? <p style={{ ...muted, marginTop: cssVars.space.sm }}>Only you can see this page until you publish the event.</p> : null}

      {showBracket ? (
        <section style={section} aria-labelledby="bracket-heading">
          <h2 id="bracket-heading" style={heading}>Bracket</h2>
          {anyLive ? (
            <p style={{ ...muted, display: "flex", alignItems: "center", gap: cssVars.space.xs }}>
              <Tag tone="danger" size="sm">Live</Tag>
              Scores update automatically.
            </p>
          ) : null}
          {matchesQuery.isLoading ? (
            <p style={muted}>Loading bracket…</p>
          ) : (
            <div style={{ padding: cssVars.space.md, background: cssVars.color.background.subtle, borderRadius: cssVars.radius.lg }}>
              <Bracket
                teams={view.teams}
                format={bracketFormat}
                matches={view.matchData}
                label={`${event.name} bracket`}
              />
            </div>
          )}
        </section>
      ) : (
        <>
          <section style={section} aria-labelledby="teams-heading">
            <h2 id="teams-heading" style={heading}>Teams</h2>
            <RegistrationPanel eventId={id} event={event} signedIn={!!session} onChanged={refresh} />
            <TeamsList teams={teams} teamSize={event.teamSize} />
          </section>

          <section style={section} aria-labelledby="bracket-heading">
            <h2 id="bracket-heading" style={heading}>Bracket</h2>
            <p style={muted}>The bracket hasn&apos;t been made yet.</p>
          </section>
        </>
      )}
    </Page>
  );
}
