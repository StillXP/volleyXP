"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Accordion, Badge, Button, Icon, IconButton, Link, List, SearchField, Select, Text } from "@squilp/react";
import textStyles from "@squilp/tokens/text-styles.module.css";
import { Bracket, MatchCard, PoolSheet, StandingsTable } from "@volleyxp/react";
import type { MatchCardProps } from "@volleyxp/core";
import { toBracketView } from "../../lib/bracketView";
import { addDays, shortDay } from "../../lib/days";
import type { StageFormat } from "../../lib/eventFormat";
import { linkLabel, planFormat } from "../../lib/formatPlan";
import { setsText, stageSetsText, stageTypeNames } from "../../lib/formatText";
import { bracketPlace, rulesFor, stageSets } from "../../lib/matchFormat";
import type { ScoringRules } from "../../lib/matchRules";
import { matchLine, scoringOrder, sheetMatch } from "../../lib/poolSheet";
import { poolFinished, poolStandings } from "../../lib/poolStandings";
import type { EnteredScore } from "../../lib/scoreSheet";
import { isPools } from "../../lib/stageFlow";
import type { StageProgress } from "../../lib/stageProgress";
import { canScore, finalPlaces, matchCards, matchName, nowAndNext, type StageData, type StageMatch } from "../../lib/stageView";
import { useWide } from "../../lib/useWide";
import { StandingsList } from "../event/StandingsList";
import { MatchTimeDialog, type MatchMove } from "./MatchTimeDialog";
import { ScoreDialog } from "./ScoreDialog";
import styles from "./stage.module.css";

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Where focus goes on a stage's page: back to the dropdown it was picked from, or to its name. */
export type Arrival = "dropdown" | "name";

/** Who a stage is about to get. */
export interface IncomingTeams {
  waitingFor: string[];
  problem: string | null;
  teams: { teamId: string; name: string; from: string }[];
}

interface Props {
  stages: StageFormat[];
  /** The key of the stage showing. */
  current: string;
  /** How many teams to plan for. */
  entrants: number;
  rules: ScoringRules;
  days: { count: number; first: string | null };
  /** How far each stage with teams has got, by its key. */
  states: Record<string, StageProgress["state"]>;
  /** Undefined while loading. */
  data: StageData | undefined;
  /** Undefined while loading, and not needed once the stage has its teams. */
  incoming: IncomingTeams | undefined;
  /** The page a stage has, for its links. */
  stageHref?: (key: string) => string;
  onStage: (key: string, from: Arrival) => void;
  /** How the person got here. Left out when the page was opened by its address. */
  arrival?: Arrival | null;
  onBack: () => void;
  /** Goes to the teams that signed up. */
  onRegistration: () => void;
  onSettings?: () => void;
  /** Both resolve to whether it was saved. */
  onConfirm: (teamIds: string[]) => Promise<boolean>;
  onClear: () => Promise<boolean>;
  onScore: (match: StageMatch, score: EnteredScore, said: string) => Promise<string | null>;
  /** The event's courts, and how a match is moved to one. Left out while matches can't have times. */
  schedule?: { courts: { id: string; name: string }[]; onMove: (match: StageMatch, move: MatchMove) => Promise<string | null> };
}

/** One stage of an event: who plays in it, then its matches, with scores to enter and the pools or bracket. */
export function StagePage({ stages, current, entrants, rules, days, states, data, incoming, stageHref, onStage, arrival, onBack, onRegistration, onSettings, onConfirm, onClear, onScore, schedule }: Props) {
  const title = useRef<HTMLHeadingElement>(null);
  const [scoring, setScoring] = useState<StageMatch | null>(null);
  const [timing, setTiming] = useState<StageMatch | null>(null);
  const [busy, setBusy] = useState(false);
  const pick = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (arrival === "dropdown") pick.current?.querySelector<HTMLElement>("select, button, [role=combobox]")?.focus();
    if (arrival === "name") title.current?.focus();
    // Only on arriving.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const plans = useMemo(() => planFormat(stages, entrants), [stages, entrants]);
  const stage = stages.find((s) => s.key === current)!;
  const cards = useMemo(() => (data ? matchCards(stage.type, data) : new Map<string, MatchCardProps>()), [data, stage.type]);

  const filled = !!data && data.matches.length > 0;
  const running = Object.keys(states).length > 0;
  const over = (m: StageMatch) => m.status === "COMPLETED" || m.status === "CANCELLED";
  const played = data?.matches.filter(over).length ?? 0;
  const finished = filled && played === data.matches.length;
  const started = !!data?.matches.some((m) => m.status === "IN_PROGRESS" || m.status === "COMPLETED" || m.games.length > 0);
  const first = stages[0]!.key === current;

  // What was pressed may be gone once it's done, so focus goes to the stage's name.
  const run = async (action: () => Promise<boolean>) => {
    setBusy(true);
    const done = await action();
    setBusy(false);
    if (done) title.current?.focus();
  };
  const closeDialogs = () => {
    setScoring(null);
    setTiming(null);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!document.activeElement || document.activeElement === document.body) title.current?.focus();
    }));
  };
  const scoreButton = (match: StageMatch) => {
    const score = canScore(match) ? <Button variant="secondary" size="sm" onPress={() => setScoring(match)}>{match.games.length > 0 || match.status === "COMPLETED" ? "Update score" : "Enter score"}</Button> : null;
    const time = schedule && match.status === "SCHEDULED" ? <IconButton variant="secondary" size="sm" icon="time" label="Change court or time" onPress={() => setTiming(match)} /> : null;
    return score || time ? <div className={styles.actions}>{score}{time}</div> : null;
  };
  const link = (key: string) => <Link variant="subtle" href={stageHref?.(key) ?? `#${key}`} onPress={() => onStage(key, "name")}>{stages.find((s) => s.key === key)!.name}</Link>;

  const parents = plans.get(current)!.parents;
  const goesTo = [...new Set(stage.next.map((l) => l.to))];
  return (
    <div className={styles.page}>
      <div className={styles.top}>
        <div className={styles.back}><Button variant="tertiary" iconStart="back" onPress={onBack}>Back to format</Button></div>
        {stages.length > 1 ? <div ref={pick} className={styles.pick}><Select label="Stage" value={current} options={stageOptions(stages, plans, states, days)} onValueChange={(key) => { if (key !== current) onStage(key, "dropdown"); }} /></div> : null}
      </div>

      <div className={styles.head}>
        <div className={styles.about}>
          <div className={styles.title}>
            <h2 ref={title} tabIndex={-1} className={textStyles["heading-sm"]}>{stage.name}</h2>
            {finished ? <Badge size="sm" tone="success" showIcon={false}>Finished</Badge> : filled ? <Badge size="sm" tone="live" variant="solid">Live</Badge> : running ? <Badge size="sm" tone="neutral">Next</Badge> : null}
            <Text color="muted" variant="body-sm">{[days.count > 1 && `Day ${stage.day}`, stageTypeNames[stage.type], stageSetsText(stage.matchFormat, rules), filled && `${played} of ${plural(data.matches.length, "match", "matches")} played`].filter(Boolean).join(" · ")}</Text>
          </div>
          <p className={cx(styles.muted, textStyles["body-sm"])}>
            {first ? <>Teams come from <Link variant="subtle" href="#registration" onPress={onRegistration}>registration</Link>. </> : parents.length > 0 ? <>Teams: {parents.map((p, i) => <Fragment key={p}>{i > 0 ? " and " : ""}{linkLabel(stages.find((s) => s.key === p)!, current)} in {link(p)}</Fragment>)}. </> : null}
            {goesTo.length > 0 ? <>Going on: {goesTo.map((to, i) => <Fragment key={to}>{i > 0 ? ", " : ""}{linkLabel(stage, to)} to {link(to)}</Fragment>)}.</> : null}
          </p>
        </div>
        {onSettings ? <Button variant="secondary" onPress={onSettings}>Settings</Button> : null}
      </div>

      {!data ? <Text color="muted">Loading the stage…</Text> : !filled ? (
        <Incoming incoming={incoming} first={first} pools={isPools(stage.type)} busy={busy} onConfirm={(ids) => void run(() => onConfirm(ids))} />
      ) : (
        <>
          {!started ? (
            <div className={styles.fresh}>
              <Text color="muted" variant="body-sm">No match has started, so you can still take the teams back out.</Text>
              <Button variant="secondary" size="sm" loading={busy} onPress={() => void run(onClear)}>Clear teams</Button>
            </div>
          ) : null}
          <Focus stage={stage} data={data} cards={cards} scoreButton={scoreButton} />
          {isPools(stage.type)
            ? <Pools stage={stage} stages={stages} rules={rules} data={data} onScore={setScoring} />
            : <BracketSection stage={stage} rules={rules} data={data} scoreButton={scoreButton} />}
        </>
      )}
      <ScoreDialog match={scoring} title={scoring && data ? matchName(stage.type, scoring, data) : "Score"} stageName={stage.name} onClose={closeDialogs} onSave={onScore}
        onTime={schedule && ((match) => { setScoring(null); setTiming(match); })} />
      {timing && schedule ? <MatchTimeDialog key={timing.id} match={timing} courts={schedule.courts} onClose={closeDialogs} onSave={(move) => schedule.onMove(timing, move)} /> : null}
    </div>
  );
}

/** Stages in the order they are played. With more than one day, each day starts with a line that can't be chosen. */
function stageOptions(stages: StageFormat[], plans: ReturnType<typeof planFormat>, states: Props["states"], days: Props["days"]) {
  const order = [...stages].sort((a, b) => a.day - b.day || plans.get(a.key)!.depth - plans.get(b.key)!.depth);
  return order.flatMap((s, i) => {
    const option = { value: s.key, label: [s.name, states[s.key] === "finished" ? "Finished" : states[s.key] && "Live"].filter(Boolean).join(" · ") };
    if (days.count < 2 || order[i - 1]?.day === s.day) return [option];
    return [{ value: `day-${s.day}`, label: [`Day ${s.day}`, days.first && shortDay(addDays(days.first, s.day - 1))].filter(Boolean).join(" · "), disabled: true }, option];
  });
}

/** The teams a stage is about to get, for the organizer to check before its matches are made. */
function Incoming({ incoming, first, pools, busy, onConfirm }: { incoming: IncomingTeams | undefined; first: boolean; pools: boolean; busy: boolean; onConfirm: (teamIds: string[]) => void }) {
  if (!incoming) return <Text color="muted">Loading its teams…</Text>;
  const { waitingFor, problem, teams } = incoming;
  if (waitingFor.length > 0) return <Text color="muted">{`Its teams are known once ${waitingFor.join(" and ")} ${waitingFor.length > 1 ? "finish" : "finishes"}.`}</Text>;
  return (
    <section className={styles.section} aria-labelledby="incoming">
      <h3 id="incoming" className={textStyles["label-lg"]}>{first ? "Teams" : "Teams moving on"}</h3>
      {problem ? <p className={cx(styles.warning, textStyles["body-md"])}><Icon name="warning" size="sm" /> {problem}.</p> : (
        <Text color="muted">
          {`Check these ${plural(teams.length, "team")}, in seed order, then confirm to make the ${pools ? "pools and matches" : "bracket"}.${first ? " That closes registration." : ""}`}
        </Text>
      )}
      {teams.length > 0 ? (
        <ol className={cx(styles.teams, textStyles["body-md"])}>
          {teams.map((t) => <li key={t.teamId}>{t.name}{first ? null : <span className={cx(styles.muted, textStyles["body-sm"])}> {t.from}</span>}</li>)}
        </ol>
      ) : null}
      {problem ? null : <div><Button loading={busy} onPress={() => onConfirm(teams.map((t) => t.teamId))}>{`Confirm ${plural(teams.length, "team")}`}</Button></div>}
    </section>
  );
}

interface Playing {
  stage: StageFormat;
  data: StageData;
  cards: Map<string, MatchCardProps>;
  scoreButton: (match: StageMatch) => React.ReactNode;
}

/** The matches being played and the next one, or a finished bracket's first two places. */
function Focus({ stage, data, cards, scoreButton }: Playing) {
  const places = finalPlaces(stage.type, data);
  if (places) {
    return (
      <section className={styles.section} aria-labelledby="places">
        <h3 id="places" className={textStyles["label-lg"]}>Final places</h3>
        <dl className={styles.places}>
          {(["Winner", "Runner-up"] as const).map((label, i) => <div key={label}><dt className={cx(styles.muted, textStyles["body-sm"])}>{label}</dt><dd className={textStyles["heading-xs"]}>{places[i]}</dd></div>)}
        </dl>
      </section>
    );
  }
  const { now, next } = nowAndNext(data.matches);
  if (now.length === 0 && !next) return null;
  return (
    <section className={styles.section} aria-labelledby="focus">
      <h3 id="focus" className={textStyles["label-lg"]}>{now.length > 0 && next ? "Now and next" : next ? "Next" : "Now"}</h3>
      <ul className={styles.matches}>
        {[...now, ...(next ? [next] : [])].map((m) => <Match key={m.id} card={cards.get(m.id)!} title={matchName(stage.type, m, data)}>{scoreButton(m)}</Match>)}
      </ul>
    </section>
  );
}

function Match({ card, title, children }: { card: MatchCardProps; title?: string; children: React.ReactNode }) {
  return (
    <li className={styles.match}>
      <MatchCard {...card} {...(title && { title })} />
      {/* Every match has this button, so each is a group with its teams' names. */}
      <div role="group" aria-label={`${title ? `${title}, ` : ""}${card.team1.name} against ${card.team2.name}`}>{children}</div>
    </li>
  );
}

/**
 * Each pool's sheet, where pressing a match opens its score, over its standings. On a phone the
 * sheet would list every match twice, so each pool is a list of its matches instead.
 */
function Pools({ stage, stages, rules, data, onScore }: Pick<Playing, "stage" | "data"> & { stages: StageFormat[]; rules: ScoringRules; onScore: (match: StageMatch) => void }) {
  const wide = useWide("48rem");
  const [query, setQuery] = useState("");
  const wanted = query.trim().toLowerCase();
  const shown = data.pools.filter((p) => p.teams.some((t) => t.name.toLowerCase().includes(wanted)));
  // Only matches of two sets can be drawn, so only they have a third number.
  const draws = stageSets(stage.matchFormat, rules) === 2;
  const finished = poolFinished(data.matches);
  const destination = (rank: number) => {
    const to = stages.find((s) => s.key === stage.next.find((l) => l.place === rank)?.to);
    return to && { label: to.name, tone: to.key === stage.next[0]!.to ? ("success" as const) : ("info" as const) };
  };
  const drawn = shown.map((pool) => {
    const matches = data.matches.filter((m) => m.poolId === pool.id && m.team1 && m.team2);
    const standings = poolStandings(pool.teams, matches).map(({ teamId, name, rank, wins, losses, draws: level, setsWon, setsLost }) => {
      const next = finished ? destination(rank) : undefined;
      return { teamId, name, rank, wins, losses, setsWon, setsLost, ...(draws && { draws: level }), ...(next && { destination: next }) };
    });
    return { pool, matches, standings, played: `${matches.filter((m) => m.status === "COMPLETED").length} of ${matches.length} played` };
  });
  return (
    <section className={styles.section} aria-labelledby="pools">
      <h3 id="pools" className={textStyles["label-lg"]}>Pools</h3>
      {data.pools.length > 8 ? (
        <div className={styles.pick}>
          <SearchField label="Find a team" value={query} onValueChange={setQuery} />
          <p role="status" className={cx(styles.muted, textStyles["body-sm"])}>{!wanted ? "" : shown.length > 0 ? `${shown.length} of ${data.pools.length} pools` : "No team matches that name."}</p>
        </div>
      ) : null}
      <Text color="muted" variant="body-sm">Press a match to enter or change its score.</Text>
      {wide ? <div className={styles.pools}>{drawn.map(({ pool, matches, played, standings }) => (
        <section key={pool.id} aria-labelledby={`pool-${pool.id}`} className={styles.pool}>
          <div className={styles.title}>
            <h4 id={`pool-${pool.id}`} className={textStyles["label-lg"]}>{pool.name}</h4>
            <Text color="muted" variant="body-sm">{played}</Text>
          </div>
          <PoolSheet caption={`${pool.name} matches`} hideCaption teams={pool.teams.map(({ teamId, name }) => ({ teamId, name }))} matches={matches.map(sheetMatch)}
            onMatchPress={(id) => { const match = matches.find((m) => m.id === id); if (match && canScore(match)) onScore(match); }} />
          <StandingsTable caption={`${pool.name} standings`} hideCaption teams={standings} />
        </section>
      ))}</div> : (
        <Accordion
          headingLevel={4}
          defaultValue={drawn.slice(0, 1).map(({ pool }) => pool.id)}
          items={drawn.map(({ pool, matches, played, standings }) => ({
            value: pool.id,
            title: `${pool.name} · ${played}`,
            content: (
              <div className={styles.section}>
                <List label={`${pool.name} matches`} items={scoringOrder(matches).map((m) => ({
                  key: m.id, title: `${m.team1!.name} vs ${m.team2!.name}`, description: matchLine(m), ...(canScore(m) && { onPress: () => onScore(m) }),
                }))} />
                <h5 className={textStyles["label-lg"]}>Standings</h5>
                <StandingsList pool={pool.name} standings={standings} />
              </div>
            ),
          }))}
        />
      )}
    </section>
  );
}

function BracketSection({ stage, rules, data, scoreButton }: Omit<Playing, "cards"> & { rules: ScoringRules }) {
  const { teams, matchData } = useMemo(() => toBracketView(data.matches), [data]);
  const keys = data.matches.map((m) => m.bracketKey);
  return (
    <section className={styles.section} aria-labelledby="bracket">
      <h3 id="bracket" className={textStyles["label-lg"]}>Bracket</h3>
      <div className={styles.bracket}>
        <Bracket teams={teams} matches={matchData} format={stage.type === "DOUBLE_ELIM" ? "double" : "single"} label={stage.name}
          roundNote={(key) => setsText(rulesFor(stage.matchFormat, rules, bracketPlace(key, keys)))}
          renderMatchActions={(key) => { const match = data.matches.find((m) => m.bracketKey === key); return match ? scoreButton(match) : null; }} />
      </div>
    </section>
  );
}
