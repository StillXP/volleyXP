import { describe, expect, it } from "vitest";
import { bracketRounds, drawBracket, matchHeight } from "../bracketDrawing";
import { layoutCanvas, type CanvasNode } from "../canvasLayout";
import type { StageFormat } from "../eventFormat";
import { linkLabel, matchCount, planFormat } from "../formatPlan";
import { roundName, setsText, stageRows } from "../formatText";
import { planBracket } from "../../server/bracketPlan";
import { sampleFormats } from "../sampleEvent";

const stage = (key: string, over: Partial<StageFormat> = {}): StageFormat => ({ key, name: key, type: "SINGLE_ELIM", day: 1, poolSize: null, matchFormat: null, next: [], ...over });
const to = (place: number, key: string, andBelow = false) => ({ place, to: key, andBelow });
const event = { bestOf: 1, pointsToWin: 25, pointsToWinLastGame: null };

describe("planFormat", () => {
  it("follows teams from pools into brackets, first places first", () => {
    const { stages } = sampleFormats.brackets;
    const plan = planFormat(stages, 16);
    expect(plan.get("pools")!.pools[0]).toEqual({ name: "Pool A", teams: ["Seed 1", "Seed 8", "Seed 9", "Seed 16"] });
    expect(plan.get("gold")!.teams.slice(0, 5)).toEqual(["1st, Pool A", "1st, Pool B", "1st, Pool C", "1st, Pool D", "2nd, Pool A"]);
    expect(plan.get("silver")).toMatchObject({ parents: ["pools"], depth: 2, warning: null });
  });

  it("keeps teams from one pool apart in the next pools, and sends a bracket's losers on", () => {
    const plan = planFormat(sampleFormats.twice.stages, 16);
    for (const pool of plan.get("second")!.pools) expect(new Set(pool.teams.map((t) => t.split(", ")[1])).size).toBe(4);
    const consolation = planFormat(sampleFormats.consolation.stages, 8).get("consolation")!;
    expect(consolation.teams).toEqual([3, 4, 5, 6, 7, 8].map((n) => `${n === 3 ? "3rd" : `${n}th`}, Open bracket`));
  });

  it("says what is wrong with a stage", () => {
    const warn = (stages: StageFormat[], teams: number) => [...planFormat(stages, teams).values()].map((p) => p.warning);
    expect(warn([stage("a"), stage("b")], 8)).toEqual([null, "No teams come here yet"]);
    expect(warn([stage("a", { next: [to(1, "b")] }), stage("b")], 8)).toEqual([null, "Needs at least 2 teams"]);
    expect(warn([stage("a")], 128)).toEqual(["A bracket holds 64 teams at most"]);
    expect(warn([stage("a", { type: "POOL_PLAY", poolSize: 2 })], 3)[0]).toMatch(/alone in its pool/);
  });

  it("counts matches as they will be made", () => {
    for (const [type, format] of [["SINGLE_ELIM", "single"], ["DOUBLE_ELIM", "double"]] as const) {
      for (const n of [2, 3, 5, 8, 13]) {
        const teams = Array.from({ length: n }, (_, i) => ({ id: String(i), name: "", seed: i + 1 }));
        expect(matchCount({ type }, { teams: teams.map((t) => t.id), pools: [] })).toBe(planBracket(teams, format).length);
      }
    }
    expect(matchCount({ type: "POOL_PLAY" }, planFormat(sampleFormats.brackets.stages, 16).get("pools")!)).toBe(24);
  });

  it("labels links", () => {
    expect(linkLabel(sampleFormats.brackets.stages[0]!, "silver")).toBe("3rd, 4th");
    expect(linkLabel({ type: "POOL_PLAY", next: [1, 2, 3, 4, 5].map((n) => to(n, "b")) }, "b")).toBe("1st to 5th");
    expect(linkLabel(stage("a", { next: [to(3, "b", true), to(2, "b")] }), "b")).toBe("Runner-up, Everyone else");
  });
});

describe("a stage's words", () => {
  it("says how matches are played", () => {
    expect([1, 2, 3].map((sets) => setsText({ sets: sets as 1 | 2 | 3, pointsToWin: 21 }))).toEqual(["1 set to 21", "2 sets to 21", "Best of 3 to 21"]);
    const [pools, gold, silver] = sampleFormats.brackets.stages;
    const plan = planFormat(sampleFormats.brackets.stages, 16);
    expect(stageRows(pools!, plan.get("pools")!, event, { winners: 0, losers: 0 })).toEqual([["Format", "Round robin"], ["Pools", "4 pools of 4"], ["Matches", "Best of 3 to 21"]]);
    expect(stageRows(gold!, plan.get("gold")!, event, bracketRounds(8, true)).slice(1)).toEqual([["Teams", "8"], ["Matches", "Best of 3 to 21"], ["Losers bracket", "1 set to 28"]]);
    expect(stageRows(silver!, plan.get("silver")!, event, bracketRounds(8, false)).at(-1)).toEqual(["Semifinals on", "Best of 3 to 21"]);
    expect(stageRows(stage("a"), { ...plan.get("gold")! }, event, bracketRounds(8, false)).at(-1)).toEqual(["Matches", "1 set to 25"]);
  });

  it("names rounds from the end of each side", () => {
    const names = (teams: number, double: boolean) => drawBracket(Array.from({ length: teams }, (_, i) => `T${i}`), double).rounds.map((r) => r.name);
    expect(names(16, false)).toEqual(["Round of 16", "Quarterfinals", "Semifinals", "Final"]);
    expect(names(8, true)).toEqual(["Winners quarterfinals", "Winners semifinals", "Winners final", "Losers round 1", "Losers round 2", "Losers semifinal", "Losers final", "Grand final"]);
    expect(roundName(true, { side: "winners", roundsFromEnd: 5 }, { winners: 5, losers: 8 })).toBe("Winners round 1");
  });
});

describe("drawBracket", () => {
  const teams = (n: number) => Array.from({ length: n }, (_, i) => `T${i + 1}`);

  it.each([2, 3, 5, 6, 8, 13, 24])("draws every match once, with none on top of another (%i teams)", (n) => {
    for (const format of ["single", "double"] as const) {
      const drawing = drawBracket(teams(n), format === "double");
      const matches = drawing.rounds.flatMap((r) => r.matches);
      const planned = planBracket(teams(n).map((name, i) => ({ id: name, name, seed: i + 1 })), format).map((m) => m.key);
      expect(matches.map((m) => m.key).sort()).toEqual(planned.sort());
      for (const a of matches) {
        expect(a.y + matchHeight).toBeLessThanOrEqual(drawing.height + 0.001);
        for (const b of matches) if (a !== b && a.x === b.x) expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(matchHeight);
      }
    }
  });

  it("shows who a place waits for, looking past byes, and names once they are known", () => {
    const sides = (d: ReturnType<typeof drawBracket>, key: string) => d.rounds.flatMap((r) => r.matches).find((m) => m.key === key)!.sides.map((s) => s.label);
    expect(sides(drawBracket(teams(4), false), "r2-m1")).toEqual(["Winner of W1", "Winner of W2"]);
    expect(sides(drawBracket(teams(3), false), "r2-m1")).toEqual(["T1", "Winner of W1"]);
    expect(sides(drawBracket(teams(4), true, { winners: new Map([["r1-m1", "T4"]]) }), "r2-m1")).toEqual(["T4", "Winner of W2"]);
    expect(sides(drawBracket(teams(4), true, { winners: new Map([["r1-m1", "T4"]]) }), "lb-r1-m1")).toEqual(["T1", "Loser of W2"]);
  });
});

describe("layoutCanvas", () => {
  const card = (id: string, column: number, height = 130, width = 268): CanvasNode => ({ id, column, width, height });
  const link = (from: string, target: string) => ({ from, to: target, label: "1st" });

  it("puts what comes next to the right, in the order it is sent", () => {
    const { nodes, links, bounds } = layoutCanvas([card("silver", 2), card("pools", 1), card("gold", 2)], [link("pools", "gold"), link("pools", "silver")]);
    const at = (id: string) => nodes.find((n) => n.id === id)!;
    expect(at("gold").x).toBeGreaterThan(at("pools").x + at("pools").width);
    expect(at("gold").y).toBeLessThan(at("silver").y);
    expect(links).toHaveLength(2);
    // Each label sits between the two cards it joins.
    for (const l of links) expect(l.x > at("pools").x + 268 && l.x < at("gold").x).toBe(true);
    expect(bounds.right).toBe(at("gold").x + 268);
  });

  it("never puts one card on another, or a line behind one, however much there is", () => {
    const cards = [1, 2, 3, 4].flatMap((c) => Array.from({ length: c * 2 }, (_, i) => card(`${c}-${i}`, c, 100 + i * 37, 268 + (i % 2) * 400)));
    const links = [...Array.from({ length: 8 }, (_, i) => link("1-0", `4-${i}`)), link("2-1", "3-0"), link("3-2", "4-1")];
    const { nodes } = layoutCanvas(cards, links);
    for (const a of nodes) for (const b of nodes) {
      if (a === b) continue;
      expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
    }
    // Eight links pass through columns 2 and 3, so their cards leave room for them.
    const second = nodes.filter((n) => n.column === 2).sort((a, b) => a.y - b.y);
    expect(second.at(-1)!.y - second[0]!.y).toBeGreaterThan(8 * 36);
  });

  it("draws nothing for an empty format", () => {
    expect(layoutCanvas([], [])).toEqual({ nodes: [], links: [], bounds: { left: 0, top: 0, right: 0, bottom: 0 } });
  });
});
