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

      <section style={section} aria-labelledby="run-heading">
        <h2 id="run-heading" style={heading}>Run a tournament</h2>
        <p style={muted}>
          Lay out pools and brackets, sign teams up, give out courts and enter scores, all in one place.
        </p>
        <div><Link as={NextLink} href="/dashboard" variant="standalone">Go to your tournaments</Link></div>
      </section>

      <section style={section} aria-labelledby="tournaments-heading">
        <h2 id="tournaments-heading" style={heading}>Tournaments</h2>
        <HomeTournaments />
      </section>
    </Page>
  );
}
