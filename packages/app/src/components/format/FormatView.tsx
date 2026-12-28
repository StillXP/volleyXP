"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button, IconButton, type MenuProps } from "@squilp/react";
import textStyles from "@squilp/tokens/text-styles.module.css";
import { layoutCanvas, type CanvasLayout } from "../../lib/canvasLayout";
import { addDays, shortDay } from "../../lib/days";
import type { StageFormat } from "../../lib/eventFormat";
import { linkLabel, matchCount, planFormat } from "../../lib/formatPlan";
import type { ScoringRules } from "../../lib/matchRules";
import type { StageProgress } from "../../lib/stageProgress";
import { useWide } from "../../lib/useWide";
import { canOpen, cardSize, StageCard, type StageView } from "./StageCard";
import { StageMenu } from "./StageMenu";
import { usePanZoom } from "./usePanZoom";
import styles from "./format.module.css";

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");
const rem = (n: number) => `${n / 16}rem`;

/** What people can do to the stages, when they can change. */
export interface Editing {
  /** The keys of the stages picked. */
  picked: string[];
  /** Picks a stage, or with `more`, adds it to what is picked or takes it out. */
  pick: (key: string, more: boolean) => void;
  clear: () => void;
  /** What a + offers: stages to add after this one, or on their own, and ones to connect it to. */
  items: (from: string | null) => MenuProps["items"];
  connect: (from: string, to: string) => void;
  /** Whether letting a line go on a stage would connect it. */
  canConnect: (from: string, to: string) => boolean;
}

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
  /** The names of a stage's courts by its key, for stages that don't use all of the event's. */
  courts?: Record<string, string>;
  /** Lets stages be picked, added and connected. */
  edit?: Editing;
  /** Opens the saved templates. */
  onTemplates?: () => void;
  /** Opens a stage's own page, from its card once it's open or has its teams. */
  onManage?: (key: string) => void;
}

/** An event's stages and how they connect: a canvas on a wide screen, a list on a phone. */
export function FormatView({ stages, entrants, rules, progress = {}, days, canvas, courts, edit, onTemplates, onManage }: Props) {
  const wide = useWide();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const plans = useMemo(() => planFormat(stages, entrants), [stages, entrants]);
  const running = Object.keys(progress).length > 0;
  const views = stages.map((stage): StageView => ({ stage, plan: plans.get(stage.key)!, progress: progress[stage.key], running, rules, courts: courts?.[stage.key], onManage: onManage && (() => onManage(stage.key)) }));
  const nameOf = (key: string) => stages.find((s) => s.key === key)!.name;
  const arrivals = ({ stage, plan }: StageView) =>
    plan.parents.length === 0 ? null : plan.parents.map((p) => `${linkLabel(stages.find((s) => s.key === p)!, stage.key)} from ${nameOf(p)}`).join(" · ");
  const dayTitle = (day: number) => {
    const matches = views.filter((v) => v.stage.day === day).reduce((sum, v) => sum + (v.progress?.matches ?? matchCount(v.stage, v.plan)), 0);
    return { day: `Day ${day}`, note: [days.first && shortDay(addDays(days.first, day - 1)), `${matches} ${matches === 1 ? "match" : "matches"}`].filter(Boolean).join(" · ") };
  };
  const shared = {
    views, open, arrivals, edit, onTemplates, dayTitle: days.count > 1 ? dayTitle : null,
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
  edit?: Editing;
  onTemplates?: () => void;
}

const AddStage = ({ edit }: { edit: Editing }) => <StageMenu label="Add a stage" trigger={<Button variant="secondary" iconStart="add">Add stage</Button>} items={edit.items(null)} />;

const Templates = ({ onPress }: { onPress: () => void }) => <span data-templates className={styles.templates}><Button variant="secondary" onPress={onPress}>Templates</Button></span>;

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
  const { views, open, arrivals, dayTitle, toggle, edit, onTemplates } = props;
  // Days read left to right, and within a day, stages follow the ones that feed them.
  const columnOf = (v: StageView) => v.stage.day * 100 + v.plan.depth;
  const crowded = (v: StageView) => views.filter((o) => columnOf(o) === columnOf(v)).length > 5;
  const layout = layoutCanvas(
    views.map((v) => ({ id: v.stage.key, column: columnOf(v), ...cardSize(v, open.has(v.stage.key), crowded(v)) })),
    views.flatMap(({ stage }) => [...new Set(stage.next.map((l) => l.to))].map((to) => ({ from: stage.key, to, label: linkLabel(stage, to) })))
  );
  const { bounds } = layout;
  const daysTop = bounds.top - 64;
  const { frame, world, percent, fit, zoomBy, reveal, focusOn, holdStill, settle, toWorld } = usePanZoom({ ...bounds, top: dayTitle ? daysTop : bounds.top });

  // After a card opens or closes, move to suit once the new layout is drawn.
  const only = edit?.picked.length === 1 ? edit.picked[0] : undefined;
  const last = useRef<{ open: ReadonlySet<string>; layout: CanvasLayout; size: string; only?: string }>({ open, layout, size: JSON.stringify(bounds), only });
  useLayoutEffect(() => {
    const before = last.current;
    last.current = { open, layout, size: JSON.stringify(bounds), only };
    if (before.open === open) {
      // Picking a stage, or adding one, brings it into view.
      if (before.only !== only) settle(layout.nodes.find((n) => n.id === only));
      else if (before.size !== last.current.size) settle();
      return;
    }
    const changed = views.map((v) => v.stage.key).filter((key) => before.open.has(key) !== open.has(key));
    const node = layout.nodes.find((n) => n.id === changed[0]);
    if (changed.length !== 1 || open.size === 0 || !node) return fit();
    if (open.has(node.id)) focusOn(node);
    else holdStill(before.layout.nodes.find((n) => n.id === node.id)!, node);
  });

  const at = new Map(layout.nodes.map((n) => [n.id, n]));
  const { line, start, endClick } = useDragToConnect(edit, toWorld);
  const [width, height] = [Math.max(1, bounds.right - bounds.left), Math.max(1, bounds.bottom - bounds.top)];
  const shownDays = dayTitle ? [...new Set(views.map((v) => v.stage.day))].sort((a, b) => a - b) : [];
  return (
    <div ref={frame} className={cx(styles.canvas, line !== null && styles.connecting)} role="group" tabIndex={0} aria-label="Format canvas. Arrow keys move around, plus and minus zoom."
      onClickCapture={endClick}
      // A press on the background puts down what was picked.
      onClick={edit && ((e) => { if (!e.shiftKey && !e.ctrlKey && !e.metaKey && !(e.target as Element).closest("[data-stage], [data-canvas-tools], [popover]")) edit.clear(); })}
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
          <defs><marker id="format-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L8 4L0 8Z" /></marker><marker id="format-arrow-hot" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path className={styles.hot} d="M0 0L8 4L0 8Z" /></marker></defs>
          {layout.links.map((l) => {
            const hot = edit?.picked.some((key) => key === l.from || key === l.to);
            return <path key={`${l.from}>${l.to}`} d={l.path} markerEnd={`url(#format-arrow${hot ? "-hot" : ""})`} className={hot ? styles.hot : undefined} />;
          })}
          {line ? (({ x, width: w, y, height: h }) => <path className={cx(styles.hot, styles.dragged)} d={`M${x + w} ${y + h / 2}C${x + w + 60} ${y + h / 2} ${line.x - 60} ${line.y} ${line.x} ${line.y}`} />)(at.get(line.from)!) : null}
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
              style={{ position: "absolute", insetInlineStart: rem(node.x), insetBlockStart: rem(node.y), inlineSize: rem(node.width), minBlockSize: rem(node.height) }}
              pick={edit && { picked: edit.picked.includes(v.stage.key), onPick: (more) => edit.pick(v.stage.key, more) }} over={line?.over === v.stage.key} off={!!line && line.from !== v.stage.key && !edit?.canConnect(line.from, v.stage.key)}>
              {edit ? (
                <div className={styles.plus} data-canvas-tools onPointerDown={(e) => start(e, v.stage.key)}>
                  <StageMenu label={`After ${v.stage.name}`} items={edit.items(v.stage.key)}
                    trigger={<IconButton icon="add" size="sm" variant="primary" label={`Add or connect a stage after ${v.stage.name}`} />} />
                </div>
              ) : null}
            </StageCard>
          );
        })}
        {layout.links.map((l) => <span key={`${l.from}>${l.to}`} aria-hidden="true" className={cx(styles.label, textStyles["label-sm"])} style={{ insetInlineStart: rem(l.x), insetBlockStart: rem(l.y) }}>{l.label}</span>)}
      </div>
      <div className={styles.toolsStart} data-canvas-tools>{edit ? <AddStage edit={edit} /> : null}{onTemplates ? <Templates onPress={onTemplates} /> : null}<AllButtons {...props} /></div>
      <div className={styles.toolsEnd} data-canvas-tools role="group" aria-label="Zoom">
        <IconButton icon="mixed" variant="secondary" label="Zoom out" onPress={() => zoomBy(1 / 1.25)} />
        <span className={cx(styles.percent, textStyles["body-sm"])} aria-live="polite">{percent}%</span>
        <IconButton icon="add" variant="secondary" label="Zoom in" onPress={() => zoomBy(1.25)} />
        <Button variant="secondary" onPress={fit}>Fit</Button>
      </div>
    </div>
  );
}

/** Dragging from a + draws a line, which connects the card it is let go on. Let go anywhere else, nothing happens. */
function useDragToConnect(edit: Editing | undefined, toWorld: (x: number, y: number) => { x: number; y: number }) {
  const [line, setLine] = useState<{ from: string; x: number; y: number; over: string | null } | null>(null);
  const dragged = useRef(false);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  const latest = useRef(edit);
  latest.current = edit;

  const start = (e: React.PointerEvent, from: string) => {
    if (e.button || !e.isPrimary || (e.target as Element).closest("[popover]")) return;
    stop.current?.();
    const [x, y] = [e.clientX, e.clientY];
    let on = false;
    const cardAt = (at: PointerEvent) => document.elementFromPoint(at.clientX, at.clientY)?.closest<HTMLElement>("[data-stage]")?.dataset.stage ?? null;
    const move = (at: PointerEvent) => {
      if (at.pointerId !== e.pointerId || (!on && Math.hypot(at.clientX - x, at.clientY - y) < 8)) return;
      on = true;
      const card = cardAt(at);
      setLine({ from, ...toWorld(at.clientX, at.clientY), over: card && latest.current?.canConnect(from, card) ? card : null });
    };
    const end = (at: PointerEvent) => {
      if (at.pointerId !== e.pointerId) return;
      stop.current?.();
      if (!on || at.type === "pointercancel") return;
      // The click that follows isn't meant for what is under it.
      dragged.current = true;
      const card = cardAt(at);
      setTimeout(() => { dragged.current = false; });
      if (card && card !== from) latest.current?.connect(from, card);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    stop.current = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      stop.current = null;
      setLine(null);
    };
  };
  const endClick = (e: React.MouseEvent) => {
    if (!dragged.current) return;
    e.stopPropagation();
    // Back on the +, the browser would open its menu.
    e.preventDefault();
  };
  return { line, start, endClick };
}

function List(props: Shared) {
  const { views, open, arrivals, dayTitle, toggle, edit, onTemplates } = props;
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
            <StageCard view={v} open={open.has(v.stage.key)} onToggle={() => toggle(v.stage.key)} arrivals={null}
              pick={edit && { picked: edit.picked.includes(v.stage.key), onPick: () => edit.pick(v.stage.key, false) }} />
          </div>
        );
      })}
      {edit || onTemplates ? <div className={styles.add}>{edit ? <AddStage edit={edit} /> : null}{onTemplates ? <Templates onPress={onTemplates} /> : null}</div> : null}
    </div>
  );
}
