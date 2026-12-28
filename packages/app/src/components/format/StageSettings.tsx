import { useId, useRef, useState } from "react";
import { Button, Checkbox, Divider, Icon, IconButton, Select, TextField, type MenuProps } from "@squilp/react";
import textStyles from "@squilp/tokens/text-styles.module.css";
import type { StageFormat } from "../../lib/eventFormat";
import {
  addRoundChange, changesOf, courtsOf, deleteStage, earliestDay, formatOf, leadsTo, makeFirst, moveRoundChange, newStageTypes, partOf, placeName, placesOf, poolSizes, rename, roundsOf,
  sendPlace, setCourts, setDay, setLosers, setMatches, setPoolSize, setType, targetsOf, type EditedFormat, type FormatPart, type NewStageType,
} from "../../lib/formatEdit";
import { listOf } from "../../lib/courts";
import { linkLabel, type StagePlan } from "../../lib/formatPlan";
import { poolsText, stageTypeNames } from "../../lib/formatText";
import type { SetFormat } from "../../lib/matchFormat";
import type { ScoringRules } from "../../lib/matchRules";
import { isPools } from "../../lib/stageFlow";
import { useDraft } from "../../lib/useDraft";
import { StageMenu } from "./StageMenu";
import styles from "./settings.module.css";

const muted = `${styles.muted} ${textStyles["body-sm"]}`;

/** What every value is, or null when they differ. */
const same = <T,>(values: T[]): T | null => (values.every((v) => v === values[0]) ? values[0]! : null);
const type = (s: StageFormat): NewStageType => (isPools(s.type) ? "POOL_PLAY" : (s.type as NewStageType));

/** A choice that says "Mixed" until one is made for every stage. */
function Choice({ label, value, options, disabled, onChange }: { label: string; value: string | null; options: { value: string; label: string; disabled?: boolean }[]; disabled?: boolean; onChange: (value: string) => void }) {
  return <Select label={label} value={value ?? ""} placeholder={value === null ? "Mixed" : undefined} options={options} disabled={disabled} onValueChange={onChange} />;
}

/** Points, saved when you leave the field. */
function Points({ label, value, disabled, onChange }: { label: string; value: number | null; disabled?: boolean; onChange: (points: number) => void }) {
  const saved = value === null ? "" : String(value);
  const [draft, setDraft] = useDraft(saved);
  const points = /^\d{1,2}$/.test(draft.trim()) && Number(draft) > 0 ? Number(draft) : null;
  const wrong = points === null && draft !== saved;
  return (
    <TextField label={label} type="number" value={draft} disabled={disabled} placeholder={value === null && !disabled ? "Mixed" : undefined} onValueChange={setDraft}
      error={wrong ? "1 to 99" : undefined} onBlur={() => { if (points !== null && points !== value) onChange(points); }} />
  );
}

function Name({ stage, onChange }: { stage: StageFormat; onChange: (name: string) => void }) {
  const [name, setName] = useDraft(stage.name);
  return (
    <TextField label="Stage name" value={name} onValueChange={(typed) => setName(typed.slice(0, 60))} error={name.trim() ? undefined : "Enter a name."}
      onBlur={() => { if (name.trim() && name.trim() !== stage.name) onChange(name.trim()); }} />
  );
}

interface Props {
  format: EditedFormat;
  plans: Map<string, StagePlan>;
  /** The stages these settings are for. */
  picked: string[];
  rules: ScoringRules;
  /** How many days the event runs. */
  days: number;
  eventCourts: { id: string; name: string }[];
  /** Where to choose the event's courts, as a link in a sentence. */
  courtsLink: React.ReactNode;
  /** The size of the first headings, under the title these sit in. */
  headingLevel: 3 | 4;
  /** What the next stage could be. */
  nextItems: MenuProps["items"];
  /** Shows how to pick several, where that can be done. */
  severalHint: boolean;
  onChange: (format: EditedFormat, said?: string) => void;
  /** Sends another stage's free places to the one picked. */
  onFeed: (from: string) => void;
}

/** The settings of the stages picked. A setting they don't share says "Mixed", and one that isn't for all of them is off. */
export function StageSettings({ format, plans, picked, rules, days, eventCourts, courtsLink, headingLevel, nextItems, severalHint, onChange, onFeed }: Props) {
  const stages = format.stages.filter((s) => picked.includes(s.key));
  const keys = stages.map((s) => s.key);
  const planOf = (s: StageFormat) => plans.get(s.key)!;
  const one = stages.length === 1 ? stages[0]! : null;
  const pools = stages.filter((s) => isPools(s.type)).length;
  const allPools = pools === stages.length;
  const allDouble = stages.every((s) => s.type === "DOUBLE_ELIM");
  const H = `h${headingLevel}` as "h3" | "h4";
  const heading = (text: string, note?: string) => <div><H className={textStyles["label-lg"]}>{text}</H>{note ? <p className={muted}>{note}</p> : null}</div>;
  const root = useRef<HTMLDivElement>(null);
  // Focus follows what was added or removed, once it is drawn.
  const focus = (selector: string) => requestAnimationFrame(() => [...(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])].at(-1)?.focus());

  const poolNote = (s: StageFormat) => {
    const { teams, pools: made } = planOf(s);
    return made.length > 0 ? `${teams.length} teams make ${poolsText(made)}.` : "Pools are worked out once teams come here.";
  };
  const firstDay = earliestDay(format.stages, keys);

  const matches = (parts: { key: string; part: FormatPart }[], forPools: boolean, disabled = false) => {
    const values = parts.flatMap(({ key, part }) => partOf(formatOf(format.stages.find((s) => s.key === key)!, rules), part) ?? []);
    const set = (change: Partial<SetFormat>) => onChange(setMatches(format, rules, parts, change));
    const short = values.some((v) => v.sets < 3);
    const sets = same(values.map((v) => v.sets));
    const lengths = [{ value: "1", label: "1 set" }, ...(forPools ? [{ value: "2", label: "2 sets" }] : []), { value: "3", label: "Best of 3" }, { value: "5", label: "Best of 5" }, ...(values.some((v) => v.sets === 7) ? [{ value: "7", label: "Best of 7" }] : [])];
    return (
      <div className={styles.three}>
        <Choice label="Length" value={sets && String(sets)} options={lengths} disabled={disabled} onChange={(v) => set({ sets: Number(v) as SetFormat["sets"] })} />
        <Points label="Points to win" value={same(values.map((v) => v.pointsToWin))} disabled={disabled} onChange={(pointsToWin) => set({ pointsToWin })} />
        <Points label="Last set" value={short ? 15 : same(values.map((v) => v.pointsToWinLastGame ?? v.pointsToWin))} disabled={disabled || short} onChange={(pointsToWinLastGame) => set({ pointsToWinLastGame })} />
      </div>
    );
  };

  // Rounds go by name, so the semifinals line up in brackets of different sizes.
  const rounds = stages.map((s) => ({ key: s.key, name: s.name, all: roundsOf(s, planOf(s)), changes: changesOf(s, planOf(s)) }));
  const used = [...new Set(rounds.flatMap((r) => r.changes.map((c) => c.name)))];
  const inAll = (rounds[0]?.all ?? []).map((r) => r.name).filter((name) => rounds.every((r) => r.all.some((o) => o.name === name)));
  const free = inAll.filter((name) => !used.includes(name));
  const roundIn = (r: (typeof rounds)[number], name: string) => r.all.find((o) => o.name === name)!;
  // "Semifinals on", but only "Final", since nothing comes after it.
  const from = (name: string) => (rounds.some((r) => [...r.all, ...r.changes].some((o) => o.name === name && o.roundsFromEnd > 0)) ? `${name} on` : name);
  const addChange = () => {
    const name = free.find((n) => /semifinals$/i.test(n)) ?? free[0]!;
    onChange(addRoundChange(format, rules, rounds.map((r) => ({ key: r.key, round: roundIn(r, name) }))));
    focus("[data-change] select");
  };

  return (
    <div ref={root} className={styles.settings}
      onKeyDown={(e) => {
        // Enter saves what is typed, as leaving the field does.
        if (e.key !== "Enter" || !(e.target instanceof HTMLInputElement) || e.target.type === "checkbox") return;
        e.target.blur();
        e.target.focus();
      }}>
      {one ? (severalHint && format.stages.length > 1 ? <p className={muted}>Shift-click other stages to edit them together.</p> : null) : (
        <div>
          <p className={textStyles["label-md"]}>{stages.map((s) => s.name).join(", ")}</p>
          <p className={muted}>Changes apply to all of them. Settings they don’t share are disabled.</p>
        </div>
      )}
      {one ? <Name stage={one} onChange={(name) => onChange(rename(format, one.key, name))} /> : <TextField label="Stage name" value="" placeholder="Each has its own" disabled />}
      <div className={pools > 0 ? styles.two : undefined}>
        <Choice label="Format" value={same(stages.map(type))} options={newStageTypes.map((t) => ({ value: t, label: stageTypeNames[t] }))} onChange={(v) => onChange(setType(format, keys, v as NewStageType))} />
        {pools > 0 ? (
          <Choice label="Max teams per pool" value={allPools ? String(same(stages.map((s) => s.poolSize)) ?? "") || null : null} disabled={!allPools}
            options={poolSizes.map((n) => ({ value: String(n), label: String(n) }))} onChange={(n) => onChange(setPoolSize(format, keys, Number(n)))} />
        ) : null}
      </div>
      {allPools ? <div className={muted}>{stages.map((s) => <p key={s.key}>{one ? poolNote(s) : `${s.name}: ${poolNote(s)}`}</p>)}</div> : null}
      {days > 1 ? (
        <div className={styles.field}>
          <Choice label="Day" value={same(stages.map((s) => String(s.day)))} options={Array.from({ length: days }, (_, i) => ({ value: String(i + 1), label: `Day ${i + 1}`, disabled: i + 1 < firstDay }))}
            onChange={(day) => { const moved = setDay(format, keys, Number(day)); onChange(moved.format, moved.said); }} />
          {firstDay > 1 ? <p className={muted}>{`Day ${firstDay} at the earliest, when ${one ? "its" : "their"} teams are decided.`}</p> : null}
        </div>
      ) : null}

      <Divider />
      {eventCourts.length === 0 ? (
        <div>{heading("Courts")}<p className={muted}>This event has no courts yet. Choose them in {courtsLink}.</p></div>
      ) : (
        <Courts format={format} stages={stages} eventCourts={eventCourts} courtsLink={courtsLink} onChange={onChange} />
      )}

      <Divider />
      {heading("Matches")}
      {matches(keys.map((key) => ({ key, part: "main" })), allPools)}
      {allPools && stages.some((s) => formatOf(s, rules).sets === 2) ? <p className={muted}>Both sets are always played, so a match can end 1–1.</p> : null}
      {stages.some((s) => s.type === "DOUBLE_ELIM") ? (() => {
        const own = stages.filter((s) => s.matchFormat?.losers).length;
        return (
          <>
            <Checkbox label="Different format in the losers bracket" checked={allDouble && own === stages.length} indeterminate={allDouble && own > 0 && own < stages.length} disabled={!allDouble}
              onCheckedChange={(on) => onChange(setLosers(format, rules, keys, on))} />
            {allDouble && own === stages.length ? <div className={styles.change} role="group" aria-label="Losers bracket">{matches(keys.map((key) => ({ key, part: "losers" })), false)}</div> : null}
          </>
        );
      })() : null}
      {!allPools && (!one || inAll.length > 0 || used.length > 0) ? (
        <>
          {heading("Round changes", pools > 0 ? "Only brackets have these." : inAll.length === 0 && !one ? "These brackets have no rounds in common." : "Switch to another format from one round to the end.")}
          {pools > 0 ? null : used.map((name) => {
            const having = rounds.filter((r) => r.changes.some((c) => c.name === name));
            const all = having.length === rounds.length;
            const at = having.map((r) => ({ key: r.key, from: r.changes.find((c) => c.name === name)! }));
            return (
              <div key={name} className={styles.change} role="group" aria-label={`From the ${name.toLowerCase()}`} data-change>
                <div className={styles.from}>
                  <Choice label="From" value={name} disabled={!all}
                    options={[...new Set([...inAll, name])].map((n) => ({ value: n, label: from(n), disabled: n !== name && used.includes(n) }))}
                    onChange={(to) => onChange(moveRoundChange(format, at.map((a) => ({ ...a, to: roundIn(rounds.find((r) => r.key === a.key)!, to) }))))} />
                  {all ? <IconButton icon="remove" label={`Remove the change from the ${name.toLowerCase()}`} onPress={() => { onChange(moveRoundChange(format, at.map((a) => ({ ...a, to: null })))); focus("[data-add-change] button"); }} /> : null}
                </div>
                {matches(at.map((a) => ({ key: a.key, part: a.from })), false, !all)}
                {all ? null : <p className={muted}>{`Only in ${having.map((r) => r.name).join(", ")}.`}</p>}
              </div>
            );
          })}
          <div data-add-change><Button variant="secondary" iconStart="add" disabled={pools > 0 || free.length === 0} onPress={addChange}>Add a round change</Button></div>
        </>
      ) : null}

      <Divider />
      {one ? <Teams format={format} stage={one} plan={planOf(one)} heading={heading} nextItems={nextItems} onChange={onChange} onFeed={onFeed} /> : <p className={muted}>Pick one stage to change its name or where its teams go next.</p>}
      {one ? (
        <>
          <Divider />
          <div><Button variant="tertiary" onPress={() => onChange(deleteStage(format, one.key), `${one.name} deleted. Undo brings it back.`)}>Delete stage</Button></div>
        </>
      ) : null}
    </div>
  );
}

/** Which of the event's courts stages are played on. Leaving a stage without one shows an error, and is saved once it has one again. */
function Courts({ format, stages, eventCourts, courtsLink, onChange }: Pick<Props, "format" | "eventCourts" | "courtsLink" | "onChange"> & { stages: StageFormat[] }) {
  const all = eventCourts.map((c) => c.id);
  const saved = stages.map((s) => ({ key: s.key, courtIds: courtsOf(format, all, s.key) }));
  const [unsaved, setUnsaved] = useState<typeof saved | null>(null);
  // Undo, or any other change to what is saved, takes over from what isn't.
  const [from, setFrom] = useState(JSON.stringify(saved));
  if (from !== JSON.stringify(saved)) {
    setFrom(JSON.stringify(saved));
    setUnsaved(null);
  }
  const chosen = unsaved ?? saved;
  const empty = stages.filter((s) => chosen.find((c) => c.key === s.key)!.courtIds.length === 0);
  const choose = (change: (used: string[]) => string[]) => {
    const next = chosen.map((c) => ({ ...c, courtIds: change(c.courtIds) }));
    const complete = next.every((c) => c.courtIds.length > 0);
    setUnsaved(complete ? null : next);
    if (complete && JSON.stringify(next) !== from) onChange(setCourts(format, all, next));
  };
  const error = useId();
  const box = (label: string, uses: number, some: boolean, change: (on: boolean) => void) => (
    <Checkbox key={label} label={label} checked={uses === stages.length} indeterminate={uses < stages.length && some} onCheckedChange={change} />
  );
  return (
    <fieldset className={styles.courts} aria-describedby={empty.length > 0 ? error : undefined}>
      <legend className={textStyles["label-lg"]}>Courts</legend>
      {box("All of this event’s courts", chosen.filter((c) => c.courtIds.length === all.length).length, chosen.some((c) => c.courtIds.length > 0), (on) => choose(() => (on ? all : [])))}
      <div className={styles.two}>
        {eventCourts.map((c) => {
          const uses = chosen.filter((o) => o.courtIds.includes(c.id)).length;
          return box(c.name, uses, uses > 0, (on) => choose((used) => all.filter((id) => (id === c.id ? on : used.includes(id)))));
        })}
      </div>
      <div aria-live="polite">
        {empty.length > 0 ? (
          <p id={error} className={`${styles.error} ${textStyles["body-sm"]}`}>
            <Icon name="error" size="sm" />
            {`Select at least one court${stages.length > 1 && empty.length < stages.length ? ` for ${listOf(empty.map((s) => s.name))}` : ""}. This isn’t saved until you do.`}
          </p>
        ) : null}
      </div>
      <p className={muted}>Every stage needs at least one. To add more, go to {courtsLink}.</p>
    </fieldset>
  );
}

/** Where a stage's teams come from and go next. */
function Teams({ format, stage, plan, heading, nextItems, onChange, onFeed }: {
  format: EditedFormat;
  stage: StageFormat;
  plan: StagePlan;
  heading: (text: string, note?: string) => React.ReactNode;
  nextItems: MenuProps["items"];
  onChange: Props["onChange"];
  onFeed: Props["onFeed"];
}) {
  const { stages } = format;
  const first = stages[0]!.key === stage.key;
  const parents = stages.filter((s) => plan.parents.includes(s.key));
  const targets = targetsOf(stages, stage.key);
  const places = placesOf(stage, plan);
  return (
    <>
      {first ? <p className={muted}>Teams come from registration.</p>
        : parents.length > 0 ? <p className={muted}>{`Teams come from ${parents.map((p) => `${linkLabel(p, stage.key)} in ${p.name}`).join(" and ")}.`}</p>
        : (
          <Select label="Teams come from" value="" placeholder="Choose a stage"
            options={[{ value: "registration", label: "Registration" }, ...stages.filter((s) => !leadsTo(stages, stage.key, s.key)).map((s) => ({ value: s.key, label: s.name }))]}
            onValueChange={(v) => (v === "registration" ? onChange(makeFirst(format, stage.key), `${stage.name} is now the first stage, so its teams come from registration.`) : onFeed(v))} />
        )}
      <Divider />
      {heading("Where teams go next", isPools(stage.type) ? "By their place in the pool." : "By how they finish.")}
      {targets.length > 0 ? (
        <div className={styles.two}>
          {places.map((place) => (
            <Select key={place} label={placeName(stage.type, place)} value={stage.next.find((l) => l.place === place)?.to ?? "none"}
              options={[{ value: "none", label: "Finished" }, ...targets.map((t) => ({ value: t.key, label: t.name }))]}
              onValueChange={(to) => onChange(sendPlace(format, stage.key, place, to === "none" ? null : to))} />
          ))}
        </div>
      ) : <p className={muted}>They’re finished. Add a stage to send some of them on.</p>}
      <div><StageMenu label={`After ${stage.name}`} trigger={<Button variant="secondary" iconStart="add">Add the next stage</Button>} items={nextItems} /></div>
    </>
  );
}
