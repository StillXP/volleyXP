import type { Metadata } from "next";
import NextLink from "next/link";
import { Link } from "@lockin/react";
import { cssVars } from "@lockin/tokens";
import { HomeTournaments } from "../components/HomeTournaments";
import { Page, heading, muted, section } from "../components/PageShell";

export const metadata: Metadata = {
  title: "VolleyXP · Run volleyball tournaments with live brackets",
  description: "Build a bracket, add your teams, and keep scores updating for everyone watching.",
};

export default function HomePage() {
  return (
    <Page>
      <h1 style={{ font: cssVars.typography.heading.xl, color: cssVars.color.text.primary }}>VolleyXP</h1>
      <p style={{ ...muted, marginTop: cssVars.space.sm, maxWidth: "52ch" }}>
        Run volleyball tournaments with live brackets. Build a bracket, add your teams, and keep scores
        updating for everyone watching.
      </p>
      <div style={{ marginTop: cssVars.space.md }}>
        <Link as={NextLink} href="/create" variant="standalone">Try the bracket generator</Link>
      </div>

      <section style={section} aria-labelledby="preview-heading">
        <h2 id="preview-heading" style={heading}>In progress: the event editor</h2>
        <p style={muted}>
          Pools, brackets and moving teams from one stage to the next. Click through a sample event to see how far it has come.
        </p>
        <div><Link as={NextLink} href="/preview" variant="standalone">Open the preview</Link></div>
      </section>

      <section style={section} aria-labelledby="tournaments-heading">
        <h2 id="tournaments-heading" style={heading}>Tournaments</h2>
        <HomeTournaments />
      </section>
    </Page>
  );
}
