"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button, IconButton, Sheet } from "@squilp/react";
import textStyles from "@squilp/tokens/text-styles.module.css";
import { courtsText } from "../../lib/courts";
import { addStage, connect, courtsOf, newStageTypes, type EditedFormat, type EditResult } from "../../lib/formatEdit";
import { planFormat } from "../../lib/formatPlan";
import { stageTypeNames } from "../../lib/formatText";
import type { ScoringRules } from "../../lib/matchRules";
import type { StageProgress } from "../../lib/stageProgress";
import { useWide } from "../../lib/useWide";
import { FormatView } from "./FormatView";
import { StageSettings } from "./StageSettings";
import styles from "./format.module.css";

interface Props {
  format: EditedFormat;
  entrants: number;
  rules: ScoringRules;
  days: { count: number; first: string | null };
  progress?: Record<string, StageProgress>;
  /** The courts the event can use, in reading order. */
  eventCourts: { id: string; name: string }[];
  /** Where to choose the event's courts, as a link in a sentence. */
  courtsLink: React.ReactNode;
  /** Off once the first stage has its matches, which leaves only looking. */
  editable: boolean;
  onChange: (format: EditedFormat, said?: string) => void;
  /** Says why something can't be done. */
  onSay: (text: string) => void;
  /** Opens the saved templates. */
  onTemplates?: () => void;
  /** Opens a stage's own page. */
  onManage?: (key: string) => void;
}

/** The canvas with everything to change it: stages to add, connect and pick, and settings for the ones picked. */
export function FormatEditor({ format, entrants, rules, days, progress, eventCourts, courtsLink, editable, onChange, onSay, onTemplates, onManage }: Props) {
  const wide = useWide();
  const [chosen, setChosen] = useState<string[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [focusTitle, setFocusTitle] = useState(0);
  useEffect(() => { if (focusTitle) title.current?.focus({ preventScroll: true }); }, [focusTitle]);
  const plans = useMemo(() => planFormat(format.stages, entrants), [format.stages, entrants]);

  // Undo, or a deleted stage, can take away one that was picked.
  const picked = editable ? chosen.filter((key) => format.stages.some((s) => s.key === key)).slice(wide ? 0 : -1) : [];
  const nameOf = (key: string) => format.stages.find((s) => s.key === key)!.name;

  const apply = (result: EditResult, pick?: string) => {
    if ("problem" in result) return onSay(result.problem);
    onChange(result.format, result.said);
    if (pick) setChosen([pick]);
  };
  const canConnect = (from: string, to: string) => !("problem" in connect(format, plans, from, to));
  const items = (from: string | null) => [
    ...newStageTypes.map((type) => ({
      key: type,
      label: `Add ${stageTypeNames[type].toLowerCase()}`,
      onPress: () => { const key = crypto.randomUUID(); apply(addStage(format, plans, key, type, from), key); },
    })),
    ...(from === null ? [] : format.stages.filter((t) => canConnect(from, t.key)).map((t) => ({ key: t.key, label: `Connect to ${t.name}`, onPress: () => apply(connect(format, plans, from, t.key), from) }))),
  ];
  const pick = (key: string, more: boolean) => {
    if (more && wide) return setChosen(picked.includes(key) ? picked.filter((k) => k !== key) : [...picked, key]);
    setChosen([key]);
    setFocusTitle((n) => n + 1);
  };
  const close = () => {
    // Leaving a field saves it, so leave it first.
    (document.activeElement as HTMLElement | null)?.blur();
    const last = picked.at(-1);
    setChosen([]);
    if (last) requestAnimationFrame(() => [...(root.current?.querySelectorAll<HTMLElement>("[data-stage]") ?? [])].find((c) => c.dataset.stage === last)?.querySelector<HTMLElement>("[data-pick]")?.focus({ preventScroll: true }));
  };

  if (format.stages.length === 0) {
    return editable ? (
      <div className={styles.empty}>
        <div className={styles.first}>
          <h3 className={textStyles["heading-xs"]}>Choose the first stage</h3>
          <p className={`${styles.muted} ${textStyles["body-sm"]}`}>Add as many as you like, in any order.</p>
          {items(null).map((i) => <Button key={i.key} variant="secondary" fullWidth onPress={i.onPress}>{i.label.replace(/^Add (.)/, (_, c: string) => c.toUpperCase())}</Button>)}
          {onTemplates ? <Button variant="tertiary" fullWidth onPress={onTemplates}>Use a template</Button> : null}
        </div>
      </div>
    ) : <p className={styles.empty}>This event was made without stages.</p>;
  }

  const allCourts = eventCourts.map((c) => c.id);
  const courts = Object.fromEntries(format.courts.map(({ key }) => {
    const own = courtsOf(format, allCourts, key);
    return [key, own.length < allCourts.length ? courtsText(eventCourts.filter((c) => own.includes(c.id)).map((c) => c.name)) : ""];
  }));
  const heading = picked.length > 1 ? `${picked.length} stages selected` : picked.length === 1 ? nameOf(picked[0]!) : "";
  const settings = picked.length > 0 ? (
    <StageSettings key={picked.join()} format={format} plans={plans} picked={picked} rules={rules} days={days.count} eventCourts={eventCourts} courtsLink={courtsLink}
      headingLevel={wide ? 4 : 3} nextItems={items(picked[0]!)} severalHint={wide} onChange={onChange} onFeed={(from) => apply(connect(format, plans, from, picked[0]!))} />
  ) : null;

  return (
    <div ref={root} className={styles.editor}
      onKeyDown={(e) => {
        if (e.key === "Escape" && wide && picked.length > 0 && !(e.target as Element).closest("[popover], select, dialog")) close();
      }}>
      <div className={styles.main}>
        <FormatView stages={format.stages} entrants={entrants} rules={rules} progress={progress} days={days} courts={courts} canvas={wide} onTemplates={onTemplates} onManage={onManage}
          edit={editable ? { picked, pick, clear: () => setChosen([]), items, connect: (from, to) => apply(connect(format, plans, from, to), from), canConnect } : undefined} />
      </div>
      <p aria-live="polite" className={styles.hidden}>{picked.length > 1 ? `${picked.map(nameOf).join(", ")} selected` : ""}</p>
      {wide ? (
        settings ? (
          <aside className={styles.panel} aria-label="Stage settings">
            <div className={styles.panelHead}>
              <h3 ref={title} tabIndex={-1} className={textStyles["heading-xs"]}>{heading}</h3>
              <IconButton icon="close" size="sm" label="Close settings" onPress={close} />
            </div>
            {settings}
          </aside>
        ) : null
      ) : (
        <Sheet title={heading || "Stage settings"} open={settings !== null} onOpenChange={(open) => { if (!open) close(); }} actions={<Button onPress={close}>Done</Button>}>{settings}</Sheet>
      )}
    </div>
  );
}
