"use client";

import { FormattedText } from "@volleyxp/react";
import { section, heading } from "./PageShell";

// What a tournament's admins write about it, in Markdown (Squilp's 0150). They edit it in Tournament Home.
export function TournamentAbout({ description }: { description: string | null }) {
  if (!description) return null;
  return (
    <section style={section} aria-labelledby="about-heading">
      <h2 id="about-heading" style={heading}>About</h2>
      <FormattedText>{description}</FormattedText>
    </section>
  );
}
