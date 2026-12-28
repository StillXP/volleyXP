import { Badge, Button, Icon, IconButton } from "@squilp/react";
import textStyles from "@squilp/tokens/text-styles.module.css";
import { bracketRounds, drawBracket, matchHeight, type BracketDrawing } from "../../lib/bracketDrawing";
import type { StageFormat } from "../../lib/eventFormat";
import type { StagePlan } from "../../lib/formatPlan";
import { setsText, stageRows, stageSetsText, stageTypeNames } from "../../lib/formatText";
import { rulesFor } from "../../lib/matchFormat";
import type { ScoringRules } from "../../lib/matchRules";
import { isPools } from "../../lib/stageFlow";
import type { StageProgress } from "../../lib/stageProgress";
import styles from "./format.module.css";

/** Everything a card shows about one stage. */
export interface StageView {
  stage: StageFormat;
  plan: StagePlan;
  /** Set once the stage has its teams. */
  progress?: StageProgress;
  /** Whether the event is under way, so stages without teams yet come next. */
  running: boolean;
  rules: ScoringRules;
  /** The courts it is played on, when it doesn't use all of the event's. */
  courts?: string;
  /** Opens its own page, from a button on an open card, and on every card with its teams. */
  onManage?: () => void;
}

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");
const rem = (n: number) => `${n / 16}rem`;

// Sizes in sixteenths of a rem, which the canvas needs before the cards are drawn. They
// follow format.module.css.
const EDGE = 34; // a card's border and padding, both sides
const HEAD = 24;
const LINE = 24; // a line of text and the gap over it
const INNER = 12; // between the head and what an open card shows
const MANAGE = 36; // the button under a closed card's lines, and the gap over it
const bracketWidth = (live: boolean) => (live ? 236 : 190);

const rowsOf = ({ stage, plan, progress, rules, courts }: StageView): [string, React.ReactNode][] => {
  const where: [string, string][] = courts ? [["Courts", courts]] : [];
  if (!progress) return [...stageRows(stage, plan, rules, bracketRounds(plan.teams.length, stage.type === "DOUBLE_ELIM")), ...where];
  const rows: [string, React.ReactNode][] = [["Format", stageTypeNames[stage.type]], ["Matches", `${progress.played} of ${progress.matches} played`]];
  if (progress.winner) rows.push(["Winner", progress.winner]);
  const { current } = progress;
  current?.teams.forEach((name, side) => rows.push([name, current.sets.length === 0 ? "–" : <span key={name} className={styles.sets}>{current.sets.map((set, i) => <span key={i}>{set[side]}</span>)}</span>]));
  return rows;
};
const compactText = ({ stage, plan, progress }: StageView) =>
  !progress ? `${stageTypeNames[stage.type]}, ${plan.teams.length} ${plan.teams.length === 1 ? "team" : "teams"}`
    : progress.winner ? `Winner: ${progress.winner}`
    : progress.current ? `${progress.current.title} ${progress.current.live ? "now" : "next"}`
    : `${progress.played} of ${progress.matches} played`;

const drawingOf = ({ stage, plan, progress }: StageView): BracketDrawing =>
  drawBracket(progress?.bracket?.teams ?? plan.teams, stage.type === "DOUBLE_ELIM", {
    winners: new Map(Object.entries(progress?.bracket?.matches ?? {}).flatMap(([key, m]) => (m.winner ? [[key, m.winner] as const] : []))),
    width: bracketWidth(!!progress),
    gap: progress ? 18 : 14,
  });
const poolsOf = ({ plan, progress }: StageView) => progress?.pools ?? plan.pools;
const poolColumns = (pools: number) => (pools > 8 ? 4 : Math.min(2, pools));

/** Whether there is anything more to show than the summary. */
export const canOpen = (view: StageView) => (view.progress ? true : view.plan.warning === null && view.plan.teams.length > 1);

export function cardSize(view: StageView, open: boolean, compact: boolean): { width: number; height: number } {
  const warning = view.plan.warning && !view.progress ? LINE + 4 : 0;
  if (open && canOpen(view)) {
    if (isPools(view.stage.type)) {
      const pools = poolsOf(view);
      const columns = poolColumns(pools.length);
      const rows = Math.ceil(pools.length / columns);
      const tallest = Math.max(0, ...pools.map((p) => p.teams.length));
      return { width: EDGE + columns * (view.progress ? 300 : 230) + (columns - 1) * INNER, height: EDGE + HEAD + INNER + rows * (26 + 20 + tallest * LINE) + (rows - 1) * INNER };
    }
    const drawing = drawingOf(view);
    return { width: Math.max(560, drawing.width + EDGE + 12), height: EDGE + HEAD + INNER + drawing.height };
  }
  if (compact) return { width: 268, height: EDGE + HEAD + LINE + warning };
  return { width: 268, height: EDGE + HEAD + rowsOf(view).length * LINE + warning + (view.progress?.current ? LINE : 0) + (view.progress && view.onManage ? MANAGE : 0) };
}

/** One stage: how it is played or how far it has got, and when open, its pools or matches. */
export function StageCard({ view, open, compact = false, onToggle, arrivals, style, pick, over = false, off = false, children }: {
  view: StageView;
  open: boolean;
  /** One line instead of a table, for a column with many stages. */
  compact?: boolean;
  onToggle: () => void;
  /** Where its teams come from, in words, since the lines are only drawn. */
  arrivals: string | null;
  style?: React.CSSProperties;
  /** Lets it be picked, to change its settings. `more` keeps what is already picked. */
  pick?: { picked: boolean; onPick: (more: boolean) => void };
  /** Marks where a line being dragged would connect. */
  over?: boolean;
  /** Fades it while a line is dragged that can't connect to it. */
  off?: boolean;
  children?: React.ReactNode;
}) {
  const { stage, plan, progress, running, rules } = view;
  const opened = open && canOpen(view);
  const inside = isPools(stage.type) ? "pools" : "matches";
  const badge = progress?.state === "finished" ? <Badge size="sm" tone="success" showIcon={false}>Finished</Badge>
    : progress ? <Badge size="sm" tone="live" variant="solid">Live</Badge>
    : running ? <Badge size="sm" tone="neutral">Next</Badge> : null;
  const manage = view.onManage && (opened || progress) ? <Button variant="secondary" size="sm" fullWidth={!opened && !compact} onPress={view.onManage}>Manage</Button> : null;
  return (
    <article
      className={cx(styles.card, pick && styles.pickable, (pick?.picked || over) && styles.picked, off && styles.off)} style={style} aria-label={stage.name} data-stage={stage.key}
      // Anywhere on the card picks it. For a keyboard or a screen reader, its name is the button.
      onClick={pick && ((e) => { if (!(e.target as Element).closest("button:not([data-pick]), [popover]")) pick.onPick(e.shiftKey || e.ctrlKey || e.metaKey); })}
    >
      <div className={styles.head}>
        <h3 className={cx(styles.name, textStyles["label-lg"])}>{pick ? <button type="button" data-pick aria-pressed={pick.picked}>{stage.name}</button> : stage.name}</h3>
        {opened ? <span className={cx(styles.muted, styles.settings, textStyles["body-sm"])}>{`${stageTypeNames[stage.type]} · ${stageSetsText(stage.matchFormat, rules)}`}</span> : null}
        {badge}
        {manage && (opened || compact) ? <span className={opened ? styles.manage : styles.compactManage}>{manage}</span> : null}
        {canOpen(view) ? (
          <span className={cx(styles.toggle, opened && styles.opened)}>
            <IconButton icon="expand" size="sm" label={`${opened ? "Hide" : "Show"} ${inside} in ${stage.name}`} onPress={onToggle} />
          </span>
        ) : null}
      </div>
      {arrivals ? <p className={styles.hidden}>{arrivals}</p> : null}
      {opened ? (
        <div className={styles.inside}>{isPools(stage.type) ? <Pools view={view} /> : <Matches view={view} />}</div>
      ) : compact ? (
        <p className={cx(styles.row, textStyles["body-sm"])}>{compactText(view)}</p>
      ) : (
        <>
          {progress?.current ? <p className={cx(styles.row, textStyles["body-sm"])}><span className={styles.now}>{`${progress.current.title} ${progress.current.live ? "now" : "next"}`}</span></p> : null}
          <dl className={cx(styles.rows, textStyles["body-sm"])}>
            {rowsOf(view).map(([label, value]) => <div key={label} className={styles.row}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
          {manage ? <div className={styles.manage}>{manage}</div> : null}
        </>
      )}
      {plan.warning && !progress ? <p className={cx(styles.warning, textStyles["body-sm"])}><Icon name="warning" size="sm" /> {plan.warning}</p> : null}
      {children}
    </article>
  );
}

function Pools({ view }: { view: StageView }) {
  const { progress, plan, stage, rules } = view;
  const two = rulesFor(stage.matchFormat, rules, null).bestOf === 2;
  return (
    <div className={cx(styles.pools, textStyles["body-sm"])} style={{ "--columns": poolColumns(poolsOf(view).length) } as React.CSSProperties}>
      {progress
        ? progress.pools.map((pool) => (
          <table key={pool.name} className={styles.pool}>
            <thead><tr><th scope="col">{pool.name}</th><th scope="col">Matches</th><th scope="col">Sets</th></tr></thead>
            <tbody>
              {pool.teams.map((t) => (
                <tr key={t.name}>
                  <th scope="row" title={t.name}>{t.name}</th>
                  <td>{two ? `${t.wins}–${t.losses}–${t.draws}` : `${t.wins}–${t.losses}`}</td>
                  <td>{`${t.setsWon}–${t.setsLost}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))
        : plan.pools.map((pool) => (
          <div key={pool.name} className={styles.pool}>
            <h4>{pool.name}</h4>
            <ul>{pool.teams.map((t) => <li key={t} title={t}>{t}</li>)}</ul>
          </div>
        ))}
    </div>
  );
}

function Matches({ view }: { view: StageView }) {
  const { stage, progress, rules } = view;
  const drawing = drawingOf(view);
  const width = bracketWidth(!!progress);
  return (
    <div className={cx(styles.bracket, textStyles["body-sm"])} style={{ inlineSize: rem(drawing.width), blockSize: rem(drawing.height) }}>
      <svg viewBox={`0 0 ${drawing.width} ${drawing.height}`} aria-hidden="true">{drawing.lines.map((d) => <path key={d} d={d} />)}</svg>
      {drawing.rounds.map((round) => {
        const sets = setsText(rulesFor(stage.matchFormat, rules, round.place));
        return (
          <section key={`${round.place.side}${round.place.roundsFromEnd}`} aria-label={`${round.name}, ${sets}`}>
            <p className={styles.round} style={{ insetInlineStart: rem(round.x), insetBlockStart: rem(round.y), inlineSize: rem(width) }}>
              {round.name}<span className={styles.muted}>{sets}</span>
            </p>
            <ul>
              {round.matches.map((m) => {
                const result = progress?.bracket?.matches[m.key];
                return (
                  <li key={m.key} className={cx(styles.match, result?.live && styles.live)} style={{ insetInlineStart: rem(m.x), insetBlockStart: rem(m.y), inlineSize: rem(width), blockSize: rem(matchHeight) }}>
                    <span className={cx(styles.id, textStyles.caption)}>{m.shortId}</span>
                    {m.sides.map((s, side) => (
                      <Side key={side} label={s.label} known={s.known && !!progress} sets={result?.sets ?? []} side={side as 0 | 1} won={!!result?.winner && result.winner === s.label} />
                    ))}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function Side({ label, known, sets, side, won = false }: { label: string; known: boolean; sets: [number, number][]; side: 0 | 1; won?: boolean }) {
  return (
    <p className={cx(styles.side, known && styles.known, won && styles.won)}>
      <span title={label}>{label}</span>
      {won ? <span className={styles.hidden}>won</span> : null}
      {sets.map((set, i) => <b key={i} className={set[side] > set[1 - side]! ? undefined : styles.lower}>{set[side]}</b>)}
    </p>
  );
}
