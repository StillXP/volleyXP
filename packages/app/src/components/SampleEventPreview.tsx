"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, IconButton, RadioGroup } from "@squilp/react";
import textStyles from "@squilp/tokens/text-styles.module.css";
import {
  clearSample, fillSample, moveSampleSeed, playSampleRound, removeSampleTeam, sampleFilled, sampleFinished, sampleFormats, sampleIncoming, sampleProgress, sampleRules,
  sampleLocked, sampleName, sampleStageData, sampleWinner, setSampleDetails, setSampleFormat, setSamplePlan, setSampleScore, startSample, type SampleEvent, type SampleFormatId,
} from "../lib/sampleEvent";
import { courtsOf, setCourts } from "../lib/formatEdit";
import { planFormat } from "../lib/formatPlan";
import { applyTemplate, templateNamed, templateOf, type SavedTemplate } from "../lib/formatTemplates";
import { FormatEditor } from "./format/FormatEditor";
import { TemplatesDialog } from "./format/TemplatesDialog";
import { StageDetailsDialog } from "./stage/StageDetailsDialog";
import { StagePage, type Arrival } from "./stage/StagePage";
import { ManageFrame } from "./ManageFrame";
import styles from "./SampleEventPreview.module.css";

type Section = "format" | "registration";
const oneDay = { count: 1, first: null };
const sampleCourts = [1, 2, 3, 4, 5, 6].map((n) => ({ id: `court-${n}`, name: `Court ${n}` }));
const sampleSize = { teamSize: 4, entryCap: 16, days: 1 };
const sampleTemplates: SavedTemplate[] = [{ id: "twice", ...sampleSize, name: sampleFormats.twice.name, stages: sampleFormats.twice.stages }];
const courtIds = sampleCourts.map((c) => c.id);
const cx = (...names: string[]) => names.join(" ");
const muted = cx(styles.muted!, textStyles["body-md"]!);

/** A sample event in the organizer's frame: pick a format, set the teams, then play it. */
export function SampleEventPreview() {
  const router = useRouter();
  const [event, setEvent] = useState<SampleEvent>(() => startSample());
  const [section, setSection] = useState<Section>("format");
  /** The stage whose own page is open. */
  const [open, setOpen] = useState<{ id: string; arrival: Arrival | null } | null>(null);
  const [editing, setEditing] = useState(false);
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
    setEvent(last.event);
    setTemplates(last.templates);
    setPast(past.slice(0, -1));
    setSaid("Undone");
  };

  const change = (next: SampleEvent, words: string) => {
    remember();
    setEvent(next);
    setSaid(words);
  };
  const go = (to: Section) => { setSection(to); setOpen(null); setSaid(""); };
  const openStage = (id: string, arrival: Arrival) => { setSection("format"); setOpen({ id, arrival }); setSaid(""); };
  const stage = section === "format" && ready ? event.stages.find((s) => s.id === open?.id) : undefined;
  const play = (id: string, toEnd: boolean) => {
    const at = (e: SampleEvent) => e.stages.find((s) => s.id === id)!;
    let next = playSampleRound(event, id);
    while (toEnd && !sampleFinished(at(next))) next = playSampleRound(next, id);
    const { name } = at(next);
    const winner = sampleWinner(at(next));
    change(next, winner ? `${winner} won the ${name}` : sampleFinished(at(next)) ? `${name} finished` : `Played a round of ${name}`);
  };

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
      onBack={() => (stage ? go("format") : router.push("/"))}
      actions={[{ key: "undo", label: "Undo", onPress: undo, disabled: past.length === 0 }, { key: "again", label: "Start again", onPress: () => change(setSamplePlan(startSample(event.run + 1, event.format), event.plan), "Started again with new scores") }]}
      primaryAction={locked || !first || stage ? undefined : { key: "start", label: "Start event", disabled: !ready, onPress: () => openStage(first.id, "name") }}
    >
      <div className={styles.page}>
        <p className={muted}>
          A preview of the event editor, with made-up teams. It runs on the same rules real events will use, and nothing here is
          saved. {stage ? "Enter scores yourself, or use the Play buttons, which are only in this preview." : "Pick a stage on the canvas to change it, or drag from a + to connect it. Open a stage and press Manage to confirm its teams and enter scores."}
        </p>
        <p role="status" aria-live="polite" className={cx(styles.said!, textStyles["body-md"]!)}>{said}</p>

        {stage ? (
          <>
            <StagePage key={stage.id} stages={event.plan.stages} current={stage.id} entrants={event.teams.length} rules={sampleRules} days={oneDay}
              states={Object.fromEntries(Object.entries(sampleProgress(event)).map(([key, p]) => [key, p.state]))}
              data={sampleStageData(stage)} incoming={{ problem: null, ...sampleIncoming(event, stage.id) }}
              arrival={open!.arrival} onStage={openStage} onBack={() => { go("format"); setFocus("format"); }} onRegistration={() => { go("registration"); setFocus("teams"); }} onSettings={() => setEditing(true)}
              onConfirm={async (ids) => { change(fillSample(event, stage.id), `${ids.length} teams are in ${stage.name}`); return true; }}
              onClear={async () => { change(clearSample(event, stage.id), `${stage.name} has no teams now`); return true; }}
              onScore={async (match, score, words) => {
                const next = setSampleScore(event, stage.id, match.id, score);
                if ("problem" in next) return next.problem;
                change(next, words);
                return null;
              }}
            >
              {sampleFinished(stage) ? null : (
                <div className={styles.row}>
                  <Button variant="secondary" size="sm" onPress={() => play(stage.id, false)}>Play a round</Button>
                  <Button variant="secondary" size="sm" onPress={() => play(stage.id, true)}>Play to the end</Button>
                </div>
              )}
            </StagePage>
            <StageDetailsDialog open={editing} onClose={() => setEditing(false)} saved={{ name: stage.name, courtIds: courtsOf(event.plan, courtIds, stage.id) }} eventCourts={sampleCourts}
              onSave={(next) => change(setSampleDetails(event, stage.id, { name: next.name, courts: setCourts(event.plan, courtIds, [{ key: stage.id, courtIds: next.courtIds }]).courts }), "Changed")} />
          </>
        ) : section === "registration" ? (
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
                const move = (seed: number) => change(moveSampleSeed(event, id, seed), `${name} is now seed ${seed}`);
                return (
                  <li key={id}>
                    <span className={textStyles["body-md"]}>{i + 1}. {name}</span>
                    {locked ? null : (
                      <>
                        <span className={styles.up}><IconButton icon="expand" size="sm" label={`Move ${name} up to seed ${i}`} disabled={i === 0} onPress={() => move(i)} /></span>
                        <IconButton icon="expand" size="sm" label={`Move ${name} down to seed ${i + 2}`} disabled={i === event.teams.length - 1} onPress={() => move(i + 2)} />
                        <IconButton icon="remove" size="sm" label={`Remove ${name}`} disabled={event.teams.length <= 8} onPress={() => {
                          change(removeSampleTeam(event, id), `${name} removed${event.waiting.length > 0 ? `. ${sampleName(event.waiting[0]!)} moved up from the waitlist` : ""}`);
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
              <h2 id="format-heading" tabIndex={-1} ref={headingRef("format")} className={textStyles["heading-sm"]}>Format</h2>
              {locked && first ? (
                <p className={muted}>{first.name} has its matches, so the format can&apos;t change.</p>
              ) : (
                <RadioGroup
                  label="Start from a whole format"
                  options={Object.entries(sampleFormats).map(([value, { name }]) => ({ value, label: name }))}
                  value={event.format}
                  onValueChange={(value) => change(setSampleFormat(event, value as SampleFormatId), `Format: ${sampleFormats[value as SampleFormatId].name}`)}
                />
              )}
            </section>
            <div className={styles.canvas}>
              <FormatEditor key={event.format} format={event.plan} entrants={event.teams.length} rules={sampleRules} progress={sampleProgress(event)} days={oneDay} eventCourts={sampleCourts}
                courtsLink="the tournament’s Courts" editable={!locked} onSay={setSaid}
                onChange={(plan, words = "Changed") => change(setSamplePlan(event, plan), words)} onTemplates={() => setChoosing(true)} onManage={ready ? (id) => openStage(id, "name") : undefined} />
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
                  change(setSamplePlan(event, { stages, courts }), words);
                }} />
            </div>
            {ready ? null : <p className={muted}>{event.stages.length === 0 ? "Add a stage to play it." : "Every stage needs teams before you can play this format."}</p>}
          </>
        )}
      </div>
    </ManageFrame>
  );
}
