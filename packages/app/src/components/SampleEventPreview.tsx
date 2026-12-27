"use client";

import { useRef, useState } from "react";
import { Button, RadioGroup, Tag } from "@lockin/react";
import { cssVars } from "@lockin/tokens";
import { Bracket, StandingsTable } from "@volleyxp/react";
import { toBracketView } from "../lib/bracketView";
import { poolStandings } from "../lib/poolStandings";
import {
  fillSample, moveSampleSeed, playSampleRound, removeSampleTeam, sampleBracketMatches, sampleFilled, sampleFinished, sampleFormats, sampleIncoming,
  sampleLocked, sampleName, sampleWinner, setSampleFormat, startSample, type SampleEvent, type SampleFormatId, type SampleStage,
} from "../lib/sampleEvent";
import { isPools } from "../lib/stageFlow";
import { heading, muted, section } from "./PageShell";

const row: React.CSSProperties = { display: "flex", flexWrap: "wrap", alignItems: "center", gap: cssVars.space.sm };

/** The tag for where a place goes next: the first stage it links to stands out from the rest. */
function destinationOf(event: SampleEvent, stage: SampleStage, rank: number) {
  const to = stage.links.find((l) => l.place === rank || (l.andBelow && rank > l.place))?.to;
  const next = event.stages.find((s) => s.id === to);
  return next ? { label: next.name, tone: to === stage.links[0]!.to ? ("success" as const) : ("info" as const) } : undefined;
}

/** A sample event to click through: play the pools, confirm who moves on, play the brackets. */
export function SampleEventPreview() {
  const [event, setEvent] = useState<SampleEvent>(() => startSample());
  const [said, setSaid] = useState("");
  const headings = useRef(new Map<string, HTMLHeadingElement>());

  const locked = sampleLocked(event);
  const first = event.stages[0]!;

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
        <Button variant="secondary" size="sm" onClick={() => { setEvent(startSample(event.run + 1, event.format)); setSaid("Started again with new scores"); }}>
          Start again with new scores
        </Button>
      </div>

      <section style={section} aria-labelledby="format-heading">
        <h2 id="format-heading" style={heading}>Format</h2>
        {locked ? (
          <p style={muted}>{sampleFormats[event.format].name}. {first.name} has its matches, so the format, teams and seeds can&apos;t change.</p>
        ) : (
          <RadioGroup
            legend="Whole formats, as an event saves them"
            options={Object.entries(sampleFormats).map(([value, { name }]) => ({ value, label: name }))}
            value={event.format}
            onValueChange={(value) => { setEvent(setSampleFormat(event, value as SampleFormatId)); setSaid(`Format: ${sampleFormats[value as SampleFormatId].name}`); }}
          />
        )}
      </section>

      {locked ? null : (
        <section style={section} aria-labelledby="teams-heading">
          <h2 id="teams-heading" tabIndex={-1} ref={(el) => { if (el) headings.current.set("teams", el); }} style={heading}>Teams</h2>
          <p style={muted}>In seed order. Move a team and the one it passes shifts by one. Remove one and the next team waiting takes the last seed.</p>
          <ol style={{ listStyle: "none", margin: 0, padding: 0, maxWidth: 640 }}>
            {event.teams.map((id, i) => {
              const name = sampleName(id);
              const move = (seed: number) => { setEvent(moveSampleSeed(event, id, seed)); setSaid(`${name} is now seed ${seed}`); };
              return (
                <li key={id} style={{ ...row, padding: `${cssVars.space.xs} 0`, borderBottom: `${cssVars.border.width.thin} solid ${cssVars.color.border.subtle}` }}>
                  <span style={{ flex: "1 1 12rem", font: cssVars.typography.body.md, color: cssVars.color.text.primary }}>{i + 1}. {name}</span>
                  <Button size="sm" variant="secondary" disabled={i === 0} aria-label={`Move ${name} up to seed ${i}`} onClick={() => move(i)}>Up</Button>
                  <Button size="sm" variant="secondary" disabled={i === event.teams.length - 1} aria-label={`Move ${name} down to seed ${i + 2}`} onClick={() => move(i + 2)}>Down</Button>
                  <Button size="sm" variant="secondary" aria-label={`Remove ${name}`} disabled={event.teams.length <= 8} onClick={() => {
                    const next = removeSampleTeam(event, id);
                    setEvent(next);
                    setSaid(`${name} removed${event.waiting.length > 0 ? `. ${sampleName(event.waiting[0]!)} moved up from the waitlist` : ""}`);
                    toHeading("teams");
                  }}>Remove</Button>
                </li>
              );
            })}
          </ol>
          <p style={muted}>{event.waiting.length > 0 ? `Waiting, in order: ${event.waiting.map(sampleName).join(", ")}` : "Nobody is waiting."}</p>
        </section>
      )}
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
                <p style={muted}>
                  {stage.id === first.id
                    ? `The ${incoming.teams.length} teams above start here. Confirming closes registration.`
                    : `These ${incoming.teams.length} teams move on, seeded in this order. Check them, then confirm.`}
                </p>
                {stage.id === first.id ? null : <ol style={{ margin: 0, paddingInlineStart: cssVars.space.lg, font: cssVars.typography.body.md, color: cssVars.color.text.primary }}>
                  {incoming.teams.map((t) => (
                    <li key={t.teamId}>{t.name} <span style={{ color: cssVars.color.text.secondary }}>({t.from})</span></li>
                  ))}
                </ol>}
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
              <div style={{ display: "flex", flexDirection: "column", gap: cssVars.space.lg }}>
                {stage.pools.map((pool) => (
                  <StandingsTable
                    key={pool.id}
                    caption={`${pool.name} standings`}
                    teams={poolStandings(pool.teams, stage.matches.filter((m) => m.poolId === pool.id)).map(({ teamId, name, rank, wins, losses, setsWon, setsLost }) => {
                      const destination = finished ? destinationOf(event, stage, rank) : undefined;
                      return { teamId, name, rank, wins, losses, setsWon, setsLost, ...(destination && { destination }) };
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
