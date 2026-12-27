"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button, IconButton } from "@squilp/react";
import textStyles from "@squilp/tokens/text-styles.module.css";
import { layoutCanvas, type CanvasLayout } from "../../lib/canvasLayout";
import { addDays, shortDay } from "../../lib/days";
import type { StageFormat } from "../../lib/eventFormat";
import { linkLabel, matchCount, planFormat } from "../../lib/formatPlan";
import type { ScoringRules } from "../../lib/matchRules";
import type { StageProgress } from "../../lib/stageProgress";
import { useWide } from "../../lib/useWide";
import { canOpen, cardSize, StageCard, type StageView } from "./StageCard";
import { usePanZoom } from "./usePanZoom";
import styles from "./format.module.css";

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");
const rem = (n: number) => `${n / 16}rem`;

interface Props {
  stages: StageFormat[];
  /** How many teams to plan for. */
  entrants: number;
  /** How a match is played in a stage with no format of its own. */
  rules: ScoringRules;
  /** How far each stage with teams has got, by its key. */
  progress?: Record<string, StageProgress>;
  /** How many days the event runs, and the date of its first, when it has one. */
  days: { count: number; first: string | null };
  /** Fills the space it is given, or shows a list. Decided by the screen when left out. */
  canvas?: boolean;
}

/** An event's stages and how they connect: a canvas on a wide screen, a list on a phone. */
export function FormatView({ stages, entrants, rules, progress = {}, days, canvas }: Props) {
  const wide = useWide();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const plans = useMemo(() => planFormat(stages, entrants), [stages, entrants]);
  const running = Object.keys(progress).length > 0;
  const views = stages.map((stage): StageView => ({ stage, plan: plans.get(stage.key)!, progress: progress[stage.key], running, rules }));
  const nameOf = (key: string) => stages.find((s) => s.key === key)!.name;
  const arrivals = ({ stage, plan }: StageView) =>
    plan.parents.length === 0 ? null : plan.parents.map((p) => `${linkLabel(stages.find((s) => s.key === p)!, stage.key)} from ${nameOf(p)}`).join(" · ");
  const dayTitle = (day: number) => {
    const matches = views.filter((v) => v.stage.day === day).reduce((sum, v) => sum + (v.progress?.matches ?? matchCount(v.stage, v.plan)), 0);
    return { day: `Day ${day}`, note: [days.first && shortDay(addDays(days.first, day - 1)), `${matches} ${matches === 1 ? "match" : "matches"}`].filter(Boolean).join(" · ") };
  };
  const shared = {
    views, open, arrivals, dayTitle: days.count > 1 ? dayTitle : null,
    toggle: (key: string) => setOpen((old) => { const next = new Set(old); if (!next.delete(key)) next.add(key); return next; }),
    setAll: (all: boolean) => setOpen(all ? new Set(views.filter(canOpen).map((v) => v.stage.key)) : new Set()),
  };
  return (canvas ?? wide) ? <Canvas {...shared} /> : <List {...shared} />;
}

interface Shared {
  views: StageView[];
  open: ReadonlySet<string>;
  arrivals: (view: StageView) => string | null;
  /** Null for an event of one day, which leaves days out. */
  dayTitle: ((day: number) => { day: string; note: string }) | null;
  toggle: (key: string) => void;
  setAll: (open: boolean) => void;
}

function AllButtons({ views, open, setAll }: Shared) {
  const openable = views.filter(canOpen);
  const opened = openable.filter((v) => open.has(v.stage.key)).length;
  const group = useRef<HTMLDivElement>(null);
  // The button just used turns off, so focus goes to the other one.
  const press = (all: boolean) => {
    setAll(all);
    requestAnimationFrame(() => group.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus({ preventScroll: true }));
  };
  if (openable.length === 0) return null;
  return (
    <div ref={group} className={styles.all}>
      <Button variant="secondary" disabled={opened === openable.length} onPress={() => press(true)}>Expand all</Button>
      <Button variant="secondary" disabled={opened === 0} onPress={() => press(false)}>Collapse all</Button>
    </div>
  );
}

function Canvas(props: Shared) {
  const { views, open, arrivals, dayTitle, toggle } = props;
  // Days read left to right, and within a day, stages follow the ones that feed them.
  const columnOf = (v: StageView) => v.stage.day * 100 + v.plan.depth;
  const crowded = (v: StageView) => views.filter((o) => columnOf(o) === columnOf(v)).length > 5;
  const layout = layoutCanvas(
    views.map((v) => ({ id: v.stage.key, column: columnOf(v), ...cardSize(v, open.has(v.stage.key), crowded(v)) })),
    views.flatMap(({ stage }) => [...new Set(stage.next.map((l) => l.to))].map((to) => ({ from: stage.key, to, label: linkLabel(stage, to) })))
  );
  const { bounds } = layout;
  const daysTop = bounds.top - 64;
  const { frame, world, percent, fit, zoomBy, reveal, focusOn, holdStill } = usePanZoom({ ...bounds, top: dayTitle ? daysTop : bounds.top });

  // After a card opens or closes, move to suit once the new layout is drawn.
  const last = useRef<{ open: ReadonlySet<string>; layout: CanvasLayout; count: number }>({ open, layout, count: views.length });
  useLayoutEffect(() => {
    const before = last.current;
    last.current = { open, layout, count: views.length };
    if (before.count !== views.length) return fit();
    if (before.open === open) return;
    const changed = views.map((v) => v.stage.key).filter((key) => before.open.has(key) !== open.has(key));
    const node = layout.nodes.find((n) => n.id === changed[0]);
    if (changed.length !== 1 || open.size === 0 || !node) return fit();
    if (open.has(node.id)) focusOn(node);
    else holdStill(before.layout.nodes.find((n) => n.id === node.id)!, node);
  });

  const at = new Map(layout.nodes.map((n) => [n.id, n]));
  const [width, height] = [Math.max(1, bounds.right - bounds.left), Math.max(1, bounds.bottom - bounds.top)];
  const shownDays = dayTitle ? [...new Set(views.map((v) => v.stage.day))].sort((a, b) => a - b) : [];
  return (
    <div ref={frame} className={styles.canvas} role="group" tabIndex={0} aria-label="Format canvas. Arrow keys move around, plus and minus zoom."
      onFocus={(e) => {
        // Tabbing to something off the screen brings its card into view.
        const card = (e.target as HTMLElement).closest<HTMLElement>("[data-stage]");
        const node = card && at.get(card.dataset.stage!);
        if (e.currentTarget.scrollLeft || e.currentTarget.scrollTop) e.currentTarget.scrollTo(0, 0);
        if (node && (e.target as HTMLElement).matches(":focus-visible")) reveal(node);
      }}
    >
      <div ref={world} className={styles.world}>
        <svg className={styles.links} aria-hidden="true" viewBox={`${bounds.left} ${bounds.top} ${width} ${height}`}
          style={{ insetInlineStart: rem(bounds.left), insetBlockStart: rem(bounds.top), inlineSize: rem(width), blockSize: rem(height) }}>
          <defs><marker id="format-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L8 4L0 8Z" /></marker></defs>
          {layout.links.map((l) => <path key={`${l.from}>${l.to}`} d={l.path} markerEnd="url(#format-arrow)" />)}
        </svg>
        {shownDays.map((day) => {
          const title = dayTitle!(day);
          const left = Math.min(...views.filter((v) => v.stage.day === day).map((v) => at.get(v.stage.key)!.x));
          return <p key={day} className={styles.day} style={{ insetInlineStart: rem(left), insetBlockStart: rem(daysTop) }}><strong className={textStyles["heading-md"]}>{title.day}</strong> <span className={cx(styles.muted, textStyles["body-md"])}>{title.note}</span></p>;
        })}
        {views.map((v) => {
          const node = at.get(v.stage.key)!;
          return (
            <StageCard key={v.stage.key} view={v} open={open.has(v.stage.key)} compact={crowded(v)} onToggle={() => toggle(v.stage.key)} arrivals={arrivals(v) && `Teams: ${arrivals(v)}`}
              style={{ position: "absolute", insetInlineStart: rem(node.x), insetBlockStart: rem(node.y), inlineSize: rem(node.width), minBlockSize: rem(node.height) }} />
          );
        })}
        {layout.links.map((l) => <span key={`${l.from}>${l.to}`} aria-hidden="true" className={cx(styles.label, textStyles["label-sm"])} style={{ insetInlineStart: rem(l.x), insetBlockStart: rem(l.y) }}>{l.label}</span>)}
      </div>
      <div className={styles.toolsStart} data-canvas-tools><AllButtons {...props} /></div>
      <div className={styles.toolsEnd} data-canvas-tools role="group" aria-label="Zoom">
        <IconButton icon="mixed" variant="secondary" label="Zoom out" onPress={() => zoomBy(1 / 1.25)} />
        <span className={cx(styles.percent, textStyles["body-sm"])} aria-live="polite">{percent}%</span>
        <IconButton icon="add" variant="secondary" label="Zoom in" onPress={() => zoomBy(1.25)} />
        <Button variant="secondary" onPress={fit}>Fit</Button>
      </div>
    </div>
  );
}

function List(props: Shared) {
  const { views, open, arrivals, dayTitle, toggle } = props;
  const ordered = [...views].sort((a, b) => a.stage.day - b.stage.day || a.plan.depth - b.plan.depth);
  return (
    <div className={styles.list}>
      <AllButtons {...props} />
      {ordered.map((v, i) => {
        const day = dayTitle && v.stage.day !== ordered[i - 1]?.stage.day ? dayTitle(v.stage.day) : null;
        const from = arrivals(v);
        return (
          <div key={v.stage.key} className={styles.step}>
            {day ? <p><strong className={textStyles["heading-sm"]}>{day.day}</strong> <span className={cx(styles.muted, textStyles["body-sm"])}>{day.note}</span></p> : null}
            {from ? <p className={cx(styles.from, textStyles["label-sm"])}>{from}</p> : null}
            <StageCard view={v} open={open.has(v.stage.key)} onToggle={() => toggle(v.stage.key)} arrivals={null} />
          </div>
        );
      })}
    </div>
  );
}
