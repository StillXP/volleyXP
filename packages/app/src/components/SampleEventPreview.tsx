"use client";

import { useRef, useState } from "react";
import { Button, Tag } from "@lockin/react";
import { cssVars } from "@lockin/tokens";
import { Bracket, StandingsTable } from "@volleyxp/react";
import { toBracketView } from "../lib/bracketView";
import { poolStandings } from "../lib/poolStandings";
import {
  fillSample, playSampleRound, sampleBracketMatches, sampleFilled, sampleFinished, sampleIncoming, sampleWinner, startSample,
  type SampleEvent, type SampleStage,
} from "../lib/sampleEvent";
import { isPools } from "../lib/stageFlow";
import { heading, muted, section } from "./PageShell";

const row: React.CSSProperties = { display: "flex", flexWrap: "wrap", alignItems: "center", gap: cssVars.space.sm };
const destinations = { gold: { label: "Gold bracket", tone: "success" }, silver: { label: "Silver bracket", tone: "info" } } as const;

/** A sample event to click through: play the pools, confirm who moves on, play the brackets. */
export function SampleEventPreview() {
  const [event, setEvent] = useState<SampleEvent>(() => startSample());
  const [said, setSaid] = useState("");
  const headings = useRef(new Map<string, HTMLHeadingElement>());

  const change = (next: SampleEvent, id: string, message: (stage: SampleStage) => string) => {
    setEvent(next);
    setSaid(message(next.stages.find((s) => s.id === id)!));
  };
  const played = (stage: SampleStage) => {
    const winner = sampleWinner(stage);
    return winner ? `${winner} won the ${stage.name}` : sampleFinished(stage) ? `${stage.name} finished` : `Played a round of ${stage.name}`;
  };
  // The button that was pressed goes away, so its stage's heading takes the focus.
  const toHeading = (id: string) => headings.current.get(id)?.focus();

  return (
    <>
      <p role="status" aria-live="polite" style={{ ...muted, minHeight: "1.5em", marginTop: cssVars.space.md }}>{said}</p>
      <div>
        <Button variant="secondary" size="sm" onClick={() => { setEvent(startSample(event.run + 1)); setSaid("Started again with new scores"); }}>
          Start again with new scores
        </Button>
      </div>
      {event.stages.map((stage) => {
        const filled = sampleFilled(stage);
        const finished = filled && sampleFinished(stage);
        const incoming = filled ? null : sampleIncoming(event, stage.id);
        const winner = sampleWinner(stage);
        return (
          <section key={stage.id} style={section} aria-labelledby={`${stage.id}-heading`}>
            <div style={row}>
              <h2 id={`${stage.id}-heading`} tabIndex={-1} ref={(el) => { if (el) headings.current.set(stage.id, el); }} style={heading}>{stage.name}</h2>
              <Tag tone={finished ? "neutral" : filled ? "info" : "neutral"} size="sm">{finished ? "Finished" : filled ? "In progress" : "Not started"}</Tag>
            </div>
            <p style={muted}>{stage.formatText}</p>

            {incoming && incoming.waitingFor.length > 0 ? (
              <p style={muted}>Its teams are known once {incoming.waitingFor.join(" and ")} finish.</p>
            ) : null}
            {incoming && incoming.teams.length > 0 ? (
              <div role="group" aria-label={`Teams for the ${stage.name}`} style={{ display: "flex", flexDirection: "column", gap: cssVars.space.sm }}>
                <p style={muted}>These {incoming.teams.length} teams move on, seeded in this order. Check them, then confirm.</p>
                <ol style={{ margin: 0, paddingInlineStart: cssVars.space.lg, font: cssVars.typography.body.md, color: cssVars.color.text.primary }}>
                  {incoming.teams.map((t) => (
                    <li key={t.teamId}>{t.name} <span style={{ color: cssVars.color.text.secondary }}>({t.from})</span></li>
                  ))}
                </ol>
                <div>
                  <Button onClick={() => { change(fillSample(event, stage.id), stage.id, () => `${incoming.teams.length} teams moved on to the ${stage.name}`); toHeading(stage.id); }}>
                    Confirm teams for {stage.name}
                  </Button>
                </div>
              </div>
            ) : null}

            {filled && !finished ? (
              <div style={row}>
                <Button size="sm" onClick={() => {
                  const next = playSampleRound(event, stage.id);
                  change(next, stage.id, played);
                  if (sampleFinished(next.stages.find((s) => s.id === stage.id)!)) toHeading(stage.id);
                }}>
                  Play a round of {stage.name}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => {
                  let next = event;
                  while (!sampleFinished(next.stages.find((s) => s.id === stage.id)!)) next = playSampleRound(next, stage.id);
                  change(next, stage.id, played);
                  toHeading(stage.id);
                }}>
                  Finish {stage.name}
                </Button>
              </div>
            ) : null}
            {winner ? <p style={{ ...muted, color: cssVars.color.text.primary }}>Winner: <strong>{winner}</strong></p> : null}

            {filled && isPools(stage.type) ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 32rem), 1fr))", gap: cssVars.space.lg }}>
                {stage.pools.map((pool) => (
                  <StandingsTable
                    key={pool.id}
                    caption={`${pool.name} standings`}
                    teams={poolStandings(pool.teams, stage.matches.filter((m) => m.poolId === pool.id)).map(({ teamId, name, rank, wins, losses, setsWon, setsLost }) => {
                      const to = stage.links.find((l) => l.place === rank)?.to as keyof typeof destinations | undefined;
                      return { teamId, name, rank, wins, losses, setsWon, setsLost, ...(finished && to && { destination: destinations[to] }) };
                    })}
                  />
                ))}
              </div>
            ) : null}
            {filled && !isPools(stage.type) ? <SampleBracket stage={stage} /> : null}
          </section>
        );
      })}
    </>
  );
}

function SampleBracket({ stage }: { stage: SampleStage }) {
  const { teams, matchData } = toBracketView(sampleBracketMatches(stage));
  return (
    <div style={{ padding: cssVars.space.md, background: cssVars.color.background.subtle, borderRadius: cssVars.radius.lg }}>
      <Bracket teams={teams} matches={matchData} format={stage.type === "DOUBLE_ELIM" ? "double" : "single"} label={stage.name} />
    </div>
  );
}
