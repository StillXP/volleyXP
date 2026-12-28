"use client";

import NextLink from "next/link";
import { useParams } from "next/navigation";
import { Link, Tag } from "@lockin/react";
import { cssVars } from "@lockin/tokens";
import { trpc } from "../../../lib/trpc";
import { authClient } from "../../../lib/auth-client";
import { statusTag } from "../../../lib/tournamentStatus";
import { useDocumentTitle } from "../../../lib/useDocumentTitle";
import { Page, section, heading, muted } from "../../../components/PageShell";
import { TournamentAbout } from "../../../components/TournamentAbout";

export default function TournamentPage() {
  const { id } = useParams<{ id: string }>();
  const { data: session } = authClient.useSession();
  const { data: tournament, isLoading } = trpc.tournament.getById.useQuery({ id });
  const isOwner = !!session && !!tournament && session.user.id === tournament.owner.id;
  useDocumentTitle(tournament?.name ?? (isLoading ? "Loading tournament" : "Tournament not found"));

  if (isLoading) {
    return <Page><p style={muted}>Loading tournament…</p></Page>;
  }
  if (!tournament) {
    return <Page><h1 style={heading}>Tournament not found</h1><p style={muted}>It may have been deleted, or the link is wrong.</p></Page>;
  }

  const status = statusTag(tournament.status);

  return (
    <Page>
      <p style={{ font: cssVars.typography.body.sm, color: cssVars.color.text.secondary }}>
        {isOwner ? (
          <>
            <Link as={NextLink} href="/dashboard">Dashboard</Link> · <Link as={NextLink} href={`/tournament/${tournament.id}/manage/home`}>Manage this tournament</Link>
          </>
        ) : <>Hosted by {tournament.owner.name}</>}
      </p>
      <div style={{ display: "flex", alignItems: "center", gap: cssVars.space.sm, flexWrap: "wrap", marginTop: cssVars.space.xs }}>
        <h1 style={{ font: cssVars.typography.heading.lg, color: cssVars.color.text.primary }}>{tournament.name}</h1>
        <Tag tone={status.tone} size="sm">{status.label}</Tag>
      </div>
      {tournament.location ? (
        <p style={{ ...muted, marginTop: cssVars.space.xs }}>
          {tournament.location.name}
          {tournament.location.address ? ` · ${tournament.location.address}` : ""}
        </p>
      ) : null}

      <TournamentAbout description={tournament.description} />

      <section style={section} aria-labelledby="events-heading">
        <h2 id="events-heading" style={heading}>Events</h2>
        {tournament.events.length === 0 ? (
          <p style={muted}>No events have been added yet.</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {tournament.events.map((event) => (
              <li
                key={event.id}
                style={{ display: "flex", alignItems: "baseline", gap: cssVars.space.sm, flexWrap: "wrap", padding: `${cssVars.space.sm} 0`, borderBottom: `${cssVars.border.width.thin} solid ${cssVars.color.border.subtle}` }}
              >
                <strong style={{ font: cssVars.typography.label.lg }}>
                  <Link as={NextLink} href={`/event/${event.id}`}>{event.name}</Link>
                </strong>
                <span style={{ font: cssVars.typography.body.sm, color: cssVars.color.text.tertiary }}>
                  {event.bestOf === 1 ? "Single game" : `Best of ${event.bestOf}`} · {event.teamSize} per team · {event._count.teams}
                  {event.entryCap ? ` of ${event.entryCap}` : ""} team{event._count.teams === 1 && !event.entryCap ? "" : "s"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Page>
  );
}
