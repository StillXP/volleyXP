"use client";

import { useState } from "react";
import { Button, Card, EmptyState, Heading, Tabs, Text } from "@squilp/react";
import type { MyResult, MyTournaments } from "../../lib/dashboard";
import { NewTournamentDialog } from "../manage/NewTournamentDialog";
import { Organizing } from "./Organizing";
import { Playing } from "./Playing";
import styles from "./Dashboard.module.css";

const views = ["organizing", "playing"] as const;
type View = (typeof views)[number];
const saved = "dashboard-view";

/** The view this device had open last. */
function lastView(): View {
  try {
    return views.find((v) => v === localStorage.getItem(saved)) ?? "organizing";
  } catch {
    return "organizing";
  }
}

/** Someone's own page. It has two views once they run a tournament, and until then only what they play in. */
export function Dashboard({ mine, results }: { mine: MyTournaments; results: MyResult[] }) {
  const [view, setView] = useState<View>(lastView);
  const [creating, setCreating] = useState(false);
  const organizes = mine.running.length > 0 || mine.past.length > 0;
  const plays = mine.teams.length > 0 || results.length > 0;
  const playing = <Playing teams={mine.teams} results={results} />;
  const choose = (next: string) => {
    setView(next as View);
    try {
      localStorage.setItem(saved, next);
    } catch {
      // Storage can be turned off. The page then opens on Organizing.
    }
  };
  return (
    <div className={styles.page}>
      <Heading level={1} size="lg">Your tournaments</Heading>
      {organizes ? (
        <Tabs
          label="Views"
          value={view}
          onValueChange={choose}
          items={[
            { value: "organizing", label: "Organizing", content: <Organizing running={mine.running} past={mine.past} onNew={() => setCreating(true)} /> },
            { value: "playing", label: "Playing", content: playing },
          ]}
        />
      ) : plays ? (
        <div className={styles.view}>
          {playing}
          <Card>
            <div className={styles.card}>
              <div className={styles.group}>
                <Heading level={2} size="sm">Run your own</Heading>
                <Text variant="body-sm" color="muted">Set up pools and brackets, sign teams up and share live scores.</Text>
              </div>
              <div><Button size="sm" variant="secondary" onPress={() => setCreating(true)}>New tournament</Button></div>
            </div>
          </Card>
        </div>
      ) : (
        <EmptyState icon="date" title="No tournaments yet" description="Make one to run, or join a team from a tournament’s page." action={<Button onPress={() => setCreating(true)}>New tournament</Button>} />
      )}
      <NewTournamentDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}
