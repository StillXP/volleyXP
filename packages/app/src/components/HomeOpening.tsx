"use client";

import { useState } from "react";
import { Button, Heading, Icon, Text } from "@squilp/react";
import { MatchCard } from "@volleyxp/react";
import type { MatchCardProps } from "@volleyxp/core";
import { StartTournamentDialog } from "./StartTournamentDialog";
import styles from "./HomeOpening.module.css";

const side = (seed: number, name: string, setScores: number[], totalSets: number, winner = false) => ({ seed, name, setScores, totalSets, winner, placeholder: false });

/** An example, drawn with the same cards as a real bracket. */
const SEMIFINALS: MatchCardProps[] = [
  { shortId: "W5", status: "completed", team1: side(1, "High Tide", [21, 22], 2, true), team2: side(5, "Side Out", [12, 20], 0) },
  { shortId: "W6", status: "completed", team1: side(2, "Net Gains", [12, 21, 11], 1), team2: side(3, "Boardwalk", [21, 16, 15], 2, true) },
];
const FINAL: MatchCardProps = { shortId: "W7", status: "live", location: "Court 1", team1: side(1, "High Tide", [21, 18, 9], 1), team2: side(3, "Boardwalk", [17, 21, 8], 1) };

const POINTS = [
  { icon: "bracket", title: "Pools and brackets", text: "Set up any format, from a single bracket to a multi-stage format" },
  { icon: "team", title: "Registration and player management", text: "Registration, seeding, waitlists and more, handled in one place" },
  { icon: "stream", title: "Live scoring and streaming", text: "Players and fans keep up with live match scoring and streaming" },
] as const;

/** What VolleyXP is, for someone who isn't signed in, and a way to start at once. */
export function HomeOpening({ onFind }: { onFind: () => void }) {
  const [starting, setStarting] = useState(false);
  return (
    <>
      <div className={styles.opening}>
        <div className={styles.intro}>
          <Heading level={1} size="xl">Volleyball tournaments made easy</Heading>
          <Text variant="body-lg" color="muted">Set up pools and brackets, sign teams up, and keep scores updating for everyone watching.</Text>
          <div className={styles.actions}>
            <Button size="lg" onPress={() => setStarting(true)}>Create a tournament</Button>
            <Button size="lg" variant="secondary" onPress={onFind}>Find a tournament</Button>
          </div>
        </div>
        {/* A picture: its teams and scores aren't anyone's. */}
        <div className={styles.bracket} aria-hidden="true">
          <div className={styles.semifinals}>
            <Text variant="label-md">Winners semifinals</Text>
            <div className={styles.matches}>
              {SEMIFINALS.map((match) => <div key={match.shortId} className={styles.match}><MatchCard {...match} centered /></div>)}
            </div>
          </div>
          <div className={styles.final}>
            <Text variant="label-md">Winners final</Text>
            <div className={styles.matches}>
              <div className={styles.match}><MatchCard {...FINAL} centered /></div>
            </div>
          </div>
        </div>
      </div>
      <ul className={styles.points}>
        {POINTS.map((point) => (
          <li key={point.title}>
            <Icon name={point.icon} size="lg" color="accent" />
            <div className={styles.point}>
              <Text variant="label-lg">{point.title}</Text>
              <Text variant="body-sm" color="muted">{point.text}</Text>
            </div>
          </li>
        ))}
      </ul>
      <StartTournamentDialog open={starting} onOpenChange={setStarting} />
    </>
  );
}
