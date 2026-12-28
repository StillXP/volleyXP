"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, IconButton, RadioGroup } from "@squilp/react";
import textStyles from "@squilp/tokens/text-styles.module.css";
import { Bracket, StandingsTable } from "@volleyxp/react";
import { toBracketView } from "../lib/bracketView";
import { poolStandings } from "../lib/poolStandings";
import {
  fillSample, moveSampleSeed, playSampleRound, removeSampleTeam, sampleBracketMatches, sampleFilled, sampleFinished, sampleFormats, sampleIncoming, sampleProgress,
  sampleLocked, sampleName, sampleWinner, setSampleFormat, setSamplePlan, startSample, type SampleEvent, type SampleFormatId, type SampleStage,
} from "../lib/sampleEvent";
import { isPools } from "../lib/stageFlow";
import { planFormat } from "../lib/formatPlan";
import { applyTemplate, templateNamed, templateOf, type SavedTemplate } from "../lib/formatTemplates";
import { FormatEditor } from "./format/FormatEditor";
import { TemplatesDialog } from "./format/TemplatesDialog";
import { ManageFrame } from "./ManageFrame";
import styles from "./SampleEventPreview.module.css";

type Section = "format" | "registration";
const sampleRules = { bestOf: 3, pointsToWin: 21, pointsToWinLastGame: 15 };
const oneDay = { count: 1, first: null };
const sampleCourts = [1, 2, 3, 4, 5, 6].map((n) => ({ id: `court-${n}`, name: `Court ${n}` }));
const sampleSize = { teamSize: 4, entryCap: 16, days: 1 };
const sampleTemplates: SavedTemplate[] = [{ id: "twice", ...sampleSize, name: sampleFormats.twice.name, stages: sampleFormats.twice.stages }];
const cx = (...names: string[]) => names.join(" ");
const muted = cx(styles.muted!, textStyles["body-md"]!);

/** The tag for where a place goes next: the first stage it links to stands out from the rest. */
function destinationOf(event: SampleEvent, stage: SampleStage, rank: number) {
  const to = stage.links.find((l) => l.place === rank || (l.andBelow && rank > l.place))?.to;
  const next = event.stages.find((s) => s.id === to);
  return next ? { label: next.name, tone: to === stage.links[0]!.to ? ("success" as const) : ("info" as const) } : undefined;
}

/** A sample event in the organizer's frame: pick a format, set the teams, then play it. */
export function SampleEventPreview() {
  const router = useRouter();
  const [event, setEvent] = useState<SampleEvent>(() => startSample());
  const [section, setSection] = useState<Section>("format");
  const [said, setSaid] = useState("");
  const [templates, setTemplates] = useState(sampleTemplates);
  const [choosing, setChoosing] = useState(false);
  const [past, setPast] = useState<{ event: SampleEvent; templates: SavedTemplate[] }[]>([]);
  const remember = () => setPast([...past, { event, templates }]);
  const headings = useRef(new Map<string, HTMLHeadingElement>());
  // Focus moves once the new screen is drawn, as the button that was pressed may be gone.
  const [focus, setFocus] = useState<string | null>(null);
  useEffect(() => {
    if (!focus) return;
    headings.current.get(focus)?.focus();
    setFocus(null);
  }, [focus]);
  const headingRef = (id: string) => (el: HTMLHeadingElement | null) => { if (el) headings.current.set(id, el); };

  const locked = sampleLocked(event);
  const finished = event.stages.every((s) => sampleFilled(s) && sampleFinished(s));
  const first = event.stages[0];
  // Whether the format could be played as it stands.
  const plans = planFormat(event.plan.stages, event.teams.length);
  const ready = event.stages.length > 0 && [...plans.values()].every((p) => p.warning === null);
  const undo = () => {
    const last = past.at(-1)!;
    // A change to the templates leaves the event as it is, which may have been played since.
    if (last.templates !== templates) setTemplates(last.templates);
    else setEvent({ ...event, plan: last.event.plan, stages: last.event.stages, format: last.event.format });
    setPast(past.slice(0, -1));
    setSaid("Undone");
  };

  const change = (next: SampleEvent, id: string, message: (stage: SampleStage) => string) => {
    setEvent(next);
    setSaid(message(next.stages.find((s) => s.id === id)!));
  };
  const played = (stage: SampleStage) => {
    const winner = sampleWinner(stage);
    return winner ? `${winner} won the ${stage.name}` : sampleFinished(stage) ? `${stage.name} finished` : `Played a round of ${stage.name}`;
  };
  const confirm = (stage: SampleStage, count: number) => {
    change(fillSample(event, stage.id), stage.id, () => `${count} teams moved on to the ${stage.name}`);
    setSection("format");
    setFocus(stage.id);
  };
  const go = (to: Section) => { setSection(to); setSaid(""); };

  return (
    <ManageFrame
      tournament={{ name: "Summer Sand Classic", host: "A sample tournament" }}
      title="Coed Quads"
      overline="Summer Sand Classic"
      status={finished ? { label: "Finished", tone: "success" } : locked ? { label: "Live", tone: "live", solid: true } : { label: "Registration open", tone: "success" }}
      sections={[
        { key: "format", label: "Format", icon: "bracket", onPress: () => go("format") },
        { key: "registration", label: "Registration", icon: "team", onPress: () => go("registration") },
      ]}
      section={section}
      onBack={() => router.push("/")}
      actions={[{ key: "undo", label: "Undo", onPress: undo, disabled: past.length === 0 || (locked && past.at(-1)!.templates === templates) }, { key: "again", label: "Start again", onPress: () => { setEvent(setSamplePlan(startSample(event.run + 1, event.format), event.plan)); setSaid("Started again with new scores"); } }]}
      primaryAction={locked || !first ? undefined : { key: "start", label: `Confirm teams for ${first.name}`, disabled: !ready, onPress: () => confirm(first, event.teams.length) }}
    >
      <div className={styles.page}>
        <p className={muted}>
          A preview of the event editor, with made-up teams. It runs on the same rules real events will use, and nothing here is
          saved. Pick a stage on the canvas to change it, or drag from a + to connect it. The stages listed under the canvas are
          only for playing it through.
        </p>
        <p role="status" aria-live="polite" className={cx(styles.said!, textStyles["body-md"]!)}>{said}</p>

        {section === "registration" ? (
          <section className={styles.section} aria-labelledby="teams-heading">
            <h2 id="teams-heading" tabIndex={-1} ref={headingRef("teams")} className={textStyles["heading-sm"]}>Teams</h2>
            <p className={muted}>
              {locked && first
                ? `${first.name} has its matches, so the teams and seeds can't change.`
                : "In seed order. Remove a team and the next one waiting takes the last seed."}
            </p>
            <ol className={styles.teams}>
              {event.teams.map((id, i) => {
                const name = sampleName(id);
                const move = (seed: number) => { setEvent(moveSampleSeed(event, id, seed)); setSaid(`${name} is now seed ${seed}`); };
                return (
                  <li key={id}>
                    <span className={textStyles["body-md"]}>{i + 1}. {name}</span>
                    {locked ? null : (
                      <>
                        <span className={styles.up}><IconButton icon="expand" size="sm" label={`Move ${name} up to seed ${i}`} disabled={i === 0} onPress={() => move(i)} /></span>
                        <IconButton icon="expand" size="sm" label={`Move ${name} down to seed ${i + 2}`} disabled={i === event.teams.length - 1} onPress={() => move(i + 2)} />
                        <IconButton icon="remove" size="sm" label={`Remove ${name}`} disabled={event.teams.length <= 8} onPress={() => {
                          setEvent(removeSampleTeam(event, id));
                          setSaid(`${name} removed${event.waiting.length > 0 ? `. ${sampleName(event.waiting[0]!)} moved up from the waitlist` : ""}`);
                          setFocus("teams");
                        }} />
                      </>
                    )}
                  </li>
                );
              })}
            </ol>
            <p className={muted}>{event.waiting.length > 0 ? `Waiting, in order: ${event.waiting.map(sampleName).join(", ")}` : "Nobody is waiting."}</p>
          </section>
        ) : (
          <>
            <section className={styles.section} aria-labelledby="format-heading">
              <h2 id="format-heading" className={textStyles["heading-sm"]}>Format</h2>
              {locked && first ? (
                <p className={muted}>{first.name} has its matches, so the format can&apos;t change.</p>
              ) : (
                <RadioGroup
                  label="Start from a whole format"
                  options={Object.entries(sampleFormats).map(([value, { name }]) => ({ value, label: name }))}
                  value={event.format}
                  onValueChange={(value) => { remember(); setEvent(setSampleFormat(event, value as SampleFormatId)); setSaid(`Format: ${sampleFormats[value as SampleFormatId].name}`); }}
                />
              )}
            </section>
            <div className={styles.canvas}>
              <FormatEditor key={event.format} format={event.plan} entrants={event.teams.length} rules={sampleRules} progress={sampleProgress(event)} days={oneDay} eventCourts={sampleCourts}
                courtsLink="the tournament’s Courts" editable={!locked} onSay={setSaid}
                onChange={(plan, words = "Changed") => { remember(); setEvent(setSamplePlan(event, plan)); setSaid(words); }} onTemplates={() => setChoosing(true)} />
              <TemplatesDialog open={choosing} onOpenChange={setChoosing} eventName="Coed Quads" hasStages={event.plan.stages.length > 0} locked={locked} templates={templates}
                onSave={async (name) => {
                  const old = templateNamed(templates, name);
                  remember();
                  setTemplates([...templates.filter((t) => t !== old), { ...templateOf(name, { ...event.plan, ...sampleSize }, sampleRules), id: old?.id ?? crypto.randomUUID() }].sort((a, b) => a.name.localeCompare(b.name)));
                  setSaid(`${name} ${old ? "replaced" : "saved"}`);
                  return true;
                }}
                onDelete={async (template) => { remember(); setTemplates(templates.filter((t) => t !== template)); setSaid(`${template.name} deleted`); return true; }}
                onApply={(template) => {
                  const { format: { stages, courts }, said: words } = applyTemplate(template, { ...event.plan, ...sampleSize }, { signed: event.teams.length, waiting: 0, mostDays: 1 });
                  remember();
                  setEvent(setSamplePlan(event, { stages, courts }));
                  setSaid(words);
                }} />
            </div>
            {ready ? null : <p className={muted}>{event.stages.length === 0 ? "Add a stage to play it." : "Every stage needs teams before you can play this format."}</p>}
            {(ready ? event.stages : []).map((stage) => (
              <StageSection key={stage.id} event={event} stage={stage} first={stage.id === first?.id} headingRef={headingRef(stage.id)}
                onConfirm={(count) => confirm(stage, count)}
                onPlay={(toEnd) => {
                  let next = playSampleRound(event, stage.id);
                  const over = () => sampleFinished(next.stages.find((s) => s.id === stage.id)!);
                  while (toEnd && !over()) next = playSampleRound(next, stage.id);
                  change(next, stage.id, played);
                  if (over()) setFocus(stage.id);
                }}
              />
            ))}
          </>
        )}
      </div>
    </ManageFrame>
  );
}

function StageSection({ event, stage, first, headingRef, onConfirm, onPlay }: {
  event: SampleEvent;
  stage: SampleStage;
  first: boolean;
  headingRef: (el: HTMLHeadingElement | null) => void;
  onConfirm: (count: number) => void;
  onPlay: (toEnd: boolean) => void;
}) {
  const filled = sampleFilled(stage);
  const finished = filled && sampleFinished(stage);
  const incoming = filled || first ? null : sampleIncoming(event, stage.id);
  const winner = sampleWinner(stage);
  return (
    <section className={styles.section} aria-labelledby={`${stage.id}-heading`}>
      <div className={styles.row}>
        <h2 id={`${stage.id}-heading`} tabIndex={-1} ref={headingRef} className={textStyles["heading-sm"]}>{stage.name}</h2>
        <Badge size="sm" tone={finished ? "success" : filled ? "live" : "neutral"} variant={filled && !finished ? "solid" : "subtle"}>{finished ? "Finished" : filled ? "Live" : "Next"}</Badge>
      </div>
      <p className={muted}>{stage.formatText}</p>

      {first && !filled ? <p className={muted}>The {event.teams.length} teams under Registration start here. Confirming them closes registration.</p> : null}
      {incoming && incoming.waitingFor.length > 0 ? <p className={muted}>Its teams are known once {incoming.waitingFor.join(" and ")} finish.</p> : null}
      {incoming && incoming.teams.length > 0 ? (
        <div role="group" aria-label={`Teams for the ${stage.name}`} className={styles.section}>
          <p className={muted}>These {incoming.teams.length} teams move on, seeded in this order. Check them, then confirm.</p>
          <ol className={cx(styles.incoming!, textStyles["body-md"]!)}>
            {incoming.teams.map((t) => <li key={t.teamId}>{t.name} <span className={styles.muted}>({t.from})</span></li>)}
          </ol>
          <div><Button onPress={() => onConfirm(incoming.teams.length)}>{`Confirm teams for ${stage.name}`}</Button></div>
        </div>
      ) : null}

      {filled && !finished ? (
        <div className={styles.row}>
          <Button onPress={() => onPlay(false)}>{`Play a round of ${stage.name}`}</Button>
          <Button variant="secondary" onPress={() => onPlay(true)}>{`Finish ${stage.name}`}</Button>
        </div>
      ) : null}
      {winner ? <p className={textStyles["body-md"]}>Winner: <strong>{winner}</strong></p> : null}

      {filled && isPools(stage.type) ? stage.pools.map((pool) => (
        <StandingsTable
          key={pool.id}
          caption={`${pool.name} standings`}
          teams={poolStandings(pool.teams, stage.matches.filter((m) => m.poolId === pool.id)).map(({ teamId, name, rank, wins, losses, setsWon, setsLost }) => {
            const destination = finished ? destinationOf(event, stage, rank) : undefined;
            return { teamId, name, rank, wins, losses, setsWon, setsLost, ...(destination && { destination }) };
          })}
        />
      )) : null}
      {filled && !isPools(stage.type) ? <SampleBracket stage={stage} /> : null}
    </section>
  );
}

function SampleBracket({ stage }: { stage: SampleStage }) {
  const { teams, matchData } = toBracketView(sampleBracketMatches(stage));
  return (
    <div className={styles.bracket}>
      <Bracket teams={teams} matches={matchData} format={stage.type === "DOUBLE_ELIM" ? "double" : "single"} label={stage.name} />
    </div>
  );
}
