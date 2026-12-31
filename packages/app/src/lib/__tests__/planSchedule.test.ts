import { describe, expect, it } from "vitest";
import { planBracket } from "../../server/bracketPlan";
import { planSchedule, type PlannedMatch } from "../planSchedule";
import { playOrder } from "../stageView";

const match = (id: string, teams = "", more: Partial<PlannedMatch> = {}): PlannedMatch => ({ id, poolId: null, teamIds: teams.split("").filter(Boolean), after: [], ...more });
const plan = (matches: PlannedMatch[], more: Partial<Parameters<typeof planSchedule>[0]> = {}) =>
  Object.fromEntries([...planSchedule({ matches, courtIds: ["1", "2"], start: 0, length: 10, ...more })].map(([id, s]) => [id, `${s.courtId}@${s.start}`]));

describe("a schedule", () => {
  it("fills the courts in the order matches are played", () => {
    expect(plan([match("a"), match("b"), match("c")])).toEqual({ a: "1@0", b: "2@0", c: "1@10" });
  });

  it("starts no match before the ones its teams come from are over", () => {
    expect(plan([match("a"), match("b"), match("c"), match("final", "", { after: ["b", "c"] })])).toMatchObject({ c: "1@10", final: "1@20" });
  });

  it("holds for every size of bracket, in the order its matches are listed", () => {
    for (const format of ["single", "double"] as const) for (let n = 2; n <= 64; n++) {
      const drawn = planBracket(Array.from({ length: n }, (_, i) => ({ id: `t${i}`, name: `T${i}`, seed: i + 1 })), format);
      const feeders = drawn.flatMap((m) => [m.winnerTo, m.loserTo].flatMap((to) => (to ? [[m.key, to.matchKey] as const] : [])));
      const order = playOrder(drawn.map((m) => ({ bracketKey: m.key, bracketPosition: m.bracketPosition, poolId: null })), []);
      const matches = order.map((m) => match(m.bracketKey, "", { after: feeders.filter(([, to]) => to === m.bracketKey).map(([from]) => from) }));
      const slots = planSchedule({ matches, courtIds: ["1", "2", "3"], start: 0, length: 10 });
      expect(slots.size).toBe(drawn.length);
      expect(new Set([...slots.values()].map((s) => `${s.courtId}@${s.start}`)).size).toBe(drawn.length);
      const early = feeders.filter(([from, to]) => slots.get(to)!.start < slots.get(from)!.start + 10);
      expect(early, `${format} ${n}`).toEqual([]);
    }
  });

  it("never has a team in two matches at once", () => {
    expect(plan([match("a", "xy"), match("b", "xz"), match("c", "vw")])).toEqual({ a: "1@0", b: "1@10", c: "2@0" });
  });

  it("keeps a pool on its court when that is no later", () => {
    const pool = (id: string, teams: string, poolId: string) => match(id, teams, { poolId });
    expect(plan([pool("a1", "ab", "A"), pool("b1", "ef", "B"), pool("b2", "gh", "B"), pool("a2", "cd", "A")])).toEqual({ a1: "1@0", b1: "2@0", b2: "2@10", a2: "1@10" });
  });

  it("skips times a court is taken, even by matches of another length", () => {
    expect(plan([match("a"), match("b")], { courtIds: ["1"], busy: new Map([["1", [{ start: 5, end: 12 }, { start: 23, end: 30 }]]]) })).toEqual({ a: "1@12", b: "1@30" });
  });

  it("leaves fixed matches where they are, and plans around their courts and teams", () => {
    expect(plan([match("a", "xy"), match("b", "vw"), match("c", "xz")], { fixed: new Map([["a", { courtId: "1", start: 0 }]]) })).toEqual({ a: "1@0", b: "2@0", c: "1@10" });
  });

  it("gives nothing a time without a court", () => expect(plan([match("a")], { courtIds: [] })).toEqual({}));
});
