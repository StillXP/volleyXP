import { ordinal, poolSize } from "@volleyxp/core";
import { bracketRounds } from "./bracketDrawing";
import { listOf } from "./courts";
import type { StageFormat } from "./eventFormat";
import type { StagePlan } from "./formatPlan";
import { roundName } from "./formatText";
import type { BracketPlace, MatchFormat, SetFormat } from "./matchFormat";
import type { ScoringRules } from "./matchRules";
import { isPools } from "./stageFlow";

// Every change the canvas can make to a format. Each one returns a whole format that can
// be saved: stages in the order they are played, links that only go forward, and no stage
// on an earlier day than one that feeds it.

export interface EditedFormat {
  /** In the order they are played. Teams enter at the first. */
  stages: StageFormat[];
  /** The courts of each stage that doesn't use all of the event's. */
  courts: { key: string; courtIds: string[] }[];
}

/** The new format and what to say about it, or why it can't be done. */
export type EditResult = { format: EditedFormat; said: string } | { problem: string };

export const newStageTypes = ["POOL_PLAY", "SINGLE_ELIM", "DOUBLE_ELIM"] as const;
export type NewStageType = (typeof newStageTypes)[number];

const maxStages = 32;
const usual: MatchFormat = { sets: 3, pointsToWin: 21, pointsToWinLastGame: 15 };

const find = (f: EditedFormat, key: string) => f.stages.find((s) => s.key === key)!;
const replace = (f: EditedFormat, keys: string[], change: (s: StageFormat) => StageFormat): EditedFormat => ({
  ...f, stages: f.stages.map((s) => (keys.includes(s.key) ? change(s) : s)),
});

/** Whether teams in one stage can end up in another. */
export function leadsTo(stages: StageFormat[], from: string, to: string): boolean {
  return from === to || (stages.find((s) => s.key === from)?.next ?? []).some((l) => leadsTo(stages, l.to, to));
}

/** The round a stage is played in: how many stages come before it, on its day. The canvas gives each its own column. */
const roundOf = (stages: StageFormat[], s: StageFormat): number => {
  const depth = (key: string): number => 1 + Math.max(0, ...stages.filter((o) => o.next.some((l) => l.to === key)).map((o) => depth(o.key)));
  return s.day * 100 + depth(s.key);
};

/** Why teams can't go from one stage to another, or null when they can. */
function blocked(stages: StageFormat[], source: StageFormat, target: StageFormat): string | null {
  if (stages[0]!.key === target.key) return `${target.name} is the first stage, so its teams come from registration.`;
  if (leadsTo(stages, target.key, source.key)) return `${target.name} is played before ${source.name}, so teams can’t go back to it.`;
  // A stage nothing feeds has no round yet, so it goes wherever it is connected.
  if (!stages.some((s) => s.next.some((l) => l.to === target.key))) return null;
  const [from, to] = [roundOf(stages, source), roundOf(stages, target)];
  if (from < to) return null;
  return from === to ? `${source.name} and ${target.name} are in the same round, so teams can’t go from one to the other.` : `${target.name} is in an earlier round than ${source.name}, so teams can’t go back to it.`;
}

/** Puts stages after the ones that feed them, and on the same day or later. */
function settle(f: EditedFormat): EditedFormat {
  const keys = new Set(f.stages.map((s) => s.key));
  const left = f.stages.map((s) => ({
    ...s,
    next: s.next.filter((l) => keys.has(l.to) && (!s.poolSize || l.place <= s.poolSize)).sort((a, b) => a.place - b.place),
  }));
  const stages: StageFormat[] = [];
  while (left.length > 0) {
    // The earliest whose own teams are all decided. Links never loop, so there is one.
    const at = Math.max(0, left.findIndex((s) => !left.some((o) => o !== s && o.next.some((l) => l.to === s.key))));
    const [stage] = left.splice(at, 1) as [StageFormat];
    stages.push(stage);
    for (const s of left) if (stage.next.some((l) => l.to === s.key)) s.day = Math.max(s.day, stage.day);
  }
  return { stages, courts: f.courts.filter((c) => keys.has(c.key)) };
}

/** The places a stage can send on: each place in its pools, or a bracket's winner, runner-up and everyone else. */
export function placesOf(stage: StageFormat, plan: StagePlan): number[] {
  const most = isPools(stage.type)
    ? plan.pools.length > 0 ? Math.max(...plan.pools.map((p) => p.teams.length)) : (stage.poolSize ?? 0)
    : plan.teams.length === 2 ? 2 : 3;
  return Array.from({ length: Math.max(most, ...stage.next.map((l) => l.place)) }, (_, i) => i + 1);
}

export const placeName = (type: StageFormat["type"], place: number) => (isPools(type) ? ordinal(place) : (["Winner", "Runner-up"][place - 1] ?? "Everyone else"));

/** The places a new link takes: half of a pool at first, then whatever is left. */
function placesToSend(stage: StageFormat, plan: StagePlan): number[] {
  const all = placesOf(stage, plan);
  const free = all.filter((p) => !stage.next.some((l) => l.place === p));
  if (free.length < all.length) return free;
  return isPools(stage.type) ? free.slice(0, Math.ceil(free.length / 2)) : free.slice(0, 2);
}

const send = (stage: StageFormat, places: number[], to: string): StageFormat => ({
  ...stage,
  next: [...stage.next.filter((l) => !places.includes(l.place)), ...places.map((place) => ({ place, andBelow: !isPools(stage.type) && place === 3, to }))],
});
const placeWords = (stage: StageFormat, places: number[]) => listOf(places.map((p) => placeName(stage.type, p)));
const allSent = (name: string) => `Every place in ${name} already goes somewhere. Change one in its settings first.`;

/** Adds a stage on its own, or as the next one for some of another stage's teams. */
export function addStage(f: EditedFormat, plans: Map<string, StagePlan>, key: string, type: NewStageType, from: string | null): EditResult {
  if (f.stages.length >= maxStages) return { problem: `An event can have ${maxStages} stages at most.` };
  const word = type === "POOL_PLAY" ? "Pools" : "Bracket";
  let name = word;
  for (let n = 2; f.stages.some((s) => s.name === name); n++) name = `${word} ${n}`;
  const source = from === null ? null : find(f, from);
  const stage: StageFormat = { key, name, type, day: source?.day ?? 1, poolSize: type === "POOL_PLAY" ? 4 : null, matchFormat: usual, next: [] };
  const added = { ...f, stages: [...f.stages, stage] };
  if (!source) return { format: settle(added), said: f.stages.length === 0 ? `${name} added.` : `${name} added. Choose which teams go there.` };
  const places = placesToSend(source, plans.get(source.key)!);
  if (places.length === 0) return { problem: allSent(source.name) };
  return { format: settle(replace(added, [source.key], (s) => send(s, places, key))), said: `${name} added. ${placeWords(source, places)} from ${source.name} go there.` };
}

/** The stages another one's teams could go on to. */
export const targetsOf = (stages: StageFormat[], from: string) => stages.filter((s) => blocked(stages, stages.find((o) => o.key === from)!, s) === null);

/** Sends some of a stage's teams on to another. */
export function connect(f: EditedFormat, plans: Map<string, StagePlan>, from: string, to: string): EditResult {
  const [source, target] = [find(f, from), find(f, to)];
  const problem = blocked(f.stages, source, target);
  if (problem) return { problem };
  if (source.next.some((l) => l.to === to)) return { problem: `${source.name} already goes to ${target.name}. Change which teams go there in its settings.` };
  const places = placesToSend(source, plans.get(from)!);
  if (places.length === 0) return { problem: allSent(source.name) };
  return { format: settle(replace(f, [from], (s) => send(s, places, to))), said: `${placeWords(source, places)} from ${source.name} go to ${target.name}.` };
}

/** Sends one place to a stage, or nowhere. */
export function sendPlace(f: EditedFormat, from: string, place: number, to: string | null): EditedFormat {
  return settle(replace(f, [from], (s) => (to ? send(s, [place], to) : { ...s, next: s.next.filter((l) => l.place !== place) })));
}

/** Makes a stage nothing feeds the one teams enter at. */
export const makeFirst = (f: EditedFormat, key: string): EditedFormat => settle({ ...f, stages: [find(f, key), ...f.stages.filter((s) => s.key !== key)] });

export const deleteStage = (f: EditedFormat, key: string): EditedFormat => settle({ ...f, stages: f.stages.filter((s) => s.key !== key) });

export const rename = (f: EditedFormat, key: string, name: string) => replace(f, [key], (s) => ({ ...s, name }));
export const setPoolSize = (f: EditedFormat, keys: string[], size: number) => settle(replace(f, keys, (s) => ({ ...s, poolSize: size })));
export const poolSizes = Array.from({ length: poolSize.max - poolSize.min + 1 }, (_, i) => poolSize.min + i);

/** The first day a stage can be on: when its teams are decided, by stages other than these. */
export const earliestDay = (stages: StageFormat[], keys: string[]) =>
  Math.max(1, ...stages.filter((s) => !keys.includes(s.key) && s.next.some((l) => keys.includes(l.to))).map((s) => s.day));

/** Moves stages to a day, and later ones with them when they'd be played too early. */
export function setDay(f: EditedFormat, keys: string[], day: number): { format: EditedFormat; said: string } {
  const format = settle(replace(f, keys, (s) => ({ ...s, day })));
  const moved = format.stages.filter((s) => !keys.includes(s.key) && s.day !== find(f, s.key).day).map((s) => s.name);
  return { format, said: moved.length > 0 ? `${listOf(moved)} moved to day ${day} too, since teams come from ${keys.length > 1 ? "these stages" : find(f, keys[0]!).name}.` : "Saved" };
}

/** Changes how stages are played, keeping what still makes sense. */
export function setType(f: EditedFormat, keys: string[], type: NewStageType): EditedFormat {
  return settle(replace(f, keys, (s) => {
    if (s.type === type || (isPools(s.type) && isPools(type))) return s;
    const { losers: _losers, rounds = [], ...main } = s.matchFormat ?? usual;
    if (isPools(type)) return { ...s, type, poolSize: 4, matchFormat: s.matchFormat && main, next: [] };
    if (isPools(s.type)) return { ...s, type, poolSize: null, matchFormat: s.matchFormat && (main.sets === 2 ? { ...usual, pointsToWin: main.pointsToWin } : main), next: [] };
    // The grand final is one more round, so "the semifinals" are counted differently.
    const shift = type === "DOUBLE_ELIM" ? 1 : -1;
    const moved = rounds.filter((r) => r.side === "winners").map((r) => ({ ...r, roundsFromEnd: Math.max(0, r.roundsFromEnd + shift) }));
    const kept = moved.filter((r, i) => moved.findIndex((o) => o.roundsFromEnd === r.roundsFromEnd) === i);
    return { ...s, type, matchFormat: s.matchFormat && { ...main, ...(kept.length > 0 && { rounds: kept }) } };
  }));
}

/** Chooses the courts of stages, each with at least one. Using every one is the same as not choosing. */
export function setCourts(f: EditedFormat, all: string[], chosen: EditedFormat["courts"]): EditedFormat {
  return { ...f, courts: [...f.courts.filter((c) => !chosen.some((o) => o.key === c.key)), ...chosen.filter((c) => c.courtIds.length < all.length)] };
}
export function courtsOf(f: Pick<EditedFormat, "courts">, all: string[], key: string): string[] {
  const own = f.courts.find((c) => c.key === key)?.courtIds.filter((id) => all.includes(id)) ?? [];
  return own.length > 0 ? all.filter((id) => own.includes(id)) : all;
}

/* ---- How matches are played ---- */

/** The part of a match format a field changes: all of it, the losers bracket, or from a round on. */
export type FormatPart = "main" | "losers" | Pick<BracketPlace, "side" | "roundsFromEnd">;

const sameRound = (a: BracketPlace, b: BracketPlace) => a.side === b.side && a.roundsFromEnd === b.roundsFromEnd;

/** A stage's own match format, written out from the event's when it has none. */
export function formatOf(stage: StageFormat, event: ScoringRules): MatchFormat {
  if (stage.matchFormat) return stage.matchFormat;
  const sets = ([1, 2, 3, 5, 7] as const).find((n) => n === event.bestOf && (n !== 2 || isPools(stage.type))) ?? 3;
  return { sets, pointsToWin: event.pointsToWin, ...(sets > 2 && event.pointsToWinLastGame && { pointsToWinLastGame: event.pointsToWinLastGame }) };
}

export function partOf(format: MatchFormat, part: FormatPart): SetFormat | undefined {
  return part === "main" ? format : part === "losers" ? format.losers : format.rounds?.find((r) => sameRound(r, part));
}

/** The set format with a change, leaving out a last set it doesn't have. */
function changed<T extends SetFormat>(old: T, change: Partial<SetFormat>): T {
  const next = { ...old, ...change };
  if (next.sets < 3) delete next.pointsToWinLastGame;
  else if (old.sets < 3) next.pointsToWinLastGame ??= Math.min(15, next.pointsToWin);
  return next;
}

/** Changes the same part of each stage's match format. */
export function setMatches(f: EditedFormat, event: ScoringRules, parts: { key: string; part: FormatPart }[], change: Partial<SetFormat>): EditedFormat {
  return replace(f, parts.map((p) => p.key), (s) => {
    const { part } = parts.find((p) => p.key === s.key)!;
    const format = formatOf(s, event);
    if (part === "main") return { ...s, matchFormat: changed(format, change) };
    if (part === "losers") return format.losers ? { ...s, matchFormat: { ...format, losers: changed(format.losers, change) } } : s;
    return { ...s, matchFormat: { ...format, rounds: format.rounds?.map((r) => (sameRound(r, part) ? changed(r, change) : r)) } };
  });
}

/** Gives stages their own losers bracket format, or takes it away. */
export const setLosers = (f: EditedFormat, event: ScoringRules, keys: string[], on: boolean) =>
  replace(f, keys, (s) => {
    const { losers, ...format } = formatOf(s, event);
    return { ...s, matchFormat: on ? { ...format, losers: losers ?? { sets: 1, pointsToWin: 28 } } : format };
  });

export interface NamedRound extends BracketPlace {
  name: string;
}

/** The rounds a bracket's format can change from: all but the opening one of each side. */
export function roundsOf(stage: StageFormat, plan: StagePlan): NamedRound[] {
  if (isPools(stage.type)) return [];
  const double = stage.type === "DOUBLE_ELIM";
  const counts = bracketRounds(plan.teams.length, double);
  const side = (which: BracketPlace["side"], rounds: number) => Array.from({ length: Math.max(0, rounds) }, (_, roundsFromEnd) => ({ side: which, roundsFromEnd }));
  return [...side("winners", double && counts.winners > 1 ? counts.winners : counts.winners - 1), ...side("losers", counts.losers - 1)].map((r) => ({ ...r, name: roundName(double, r, counts) }));
}
/** The rounds a stage's format does change from. */
export function changesOf(stage: StageFormat, plan: StagePlan): NamedRound[] {
  const double = stage.type === "DOUBLE_ELIM";
  return (stage.matchFormat?.rounds ?? []).map(({ side, roundsFromEnd }) => ({ side, roundsFromEnd, name: roundName(double, { side, roundsFromEnd }, bracketRounds(plan.teams.length, double)) }));
}

/** Changes the format from a round on. Each stage says which round, as brackets differ in size. */
export function addRoundChange(f: EditedFormat, event: ScoringRules, at: { key: string; round: BracketPlace }[]): EditedFormat {
  // They all get the first one's step up, so they start out the same.
  const first = formatOf(find(f, at[0]!.key), event);
  const base = (at[0]!.round.side === "losers" && first.losers) || first;
  const step: SetFormat = base.sets === 1 ? { sets: 3, pointsToWin: 21, pointsToWinLastGame: 15 } : { sets: 5, pointsToWin: base.pointsToWin, pointsToWinLastGame: base.pointsToWinLastGame ?? 15 };
  return replace(f, at.map((a) => a.key), (s) => {
    const { side, roundsFromEnd } = at.find((a) => a.key === s.key)!.round;
    const format = formatOf(s, event);
    return { ...s, matchFormat: { ...format, rounds: [...(format.rounds ?? []), { side, roundsFromEnd, ...step }] } };
  });
}

/** Moves a change to another round, or takes it out. */
export function moveRoundChange(f: EditedFormat, at: { key: string; from: BracketPlace; to: BracketPlace | null }[]): EditedFormat {
  return replace(f, at.map((a) => a.key), (s) => {
    const { from, to } = at.find((a) => a.key === s.key)!;
    const { rounds = [], ...format } = s.matchFormat!;
    const next = rounds.flatMap((r) => (!sameRound(r, from) ? [r] : to ? [{ ...r, side: to.side, roundsFromEnd: to.roundsFromEnd }] : []));
    return { ...s, matchFormat: { ...format, ...(next.length > 0 && { rounds: next }) } };
  });
}
