import type { Metadata } from "next";
import NextLink from "next/link";
import { Link } from "@lockin/react";
import { cssVars } from "@lockin/tokens";
import { SampleEventPreview } from "../../components/SampleEventPreview";
import { Page, muted } from "../../components/PageShell";

export const metadata: Metadata = {
  title: "Event editor preview · Volley",
  description: "A sample event that shows the new event editor's rules as they are built.",
  // Unfinished work, so search engines should skip it.
  robots: { index: false },
};

export default function PreviewPage() {
  return (
    <Page wide>
      <p style={{ font: cssVars.typography.body.sm }}><Link as={NextLink} href="/">Home</Link></p>
      <h1 style={{ font: cssVars.typography.heading.lg, color: cssVars.color.text.primary, marginTop: cssVars.space.xs }}>Event editor preview</h1>
      <p style={{ ...muted, marginTop: cssVars.space.sm, maxWidth: "65ch" }}>
        A sample event with made-up teams. Pick a format, set the teams, then play each stage and confirm who moves on. It runs on the
        same rules real events will use. Nothing here is saved, and these screens aren&apos;t the final design.
      </p>
      <SampleEventPreview />
    </Page>
  );
}
