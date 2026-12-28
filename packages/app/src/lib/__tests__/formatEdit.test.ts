import { describe, expect, it } from "vitest";
import { stagesInput, type StageFormat } from "../eventFormat";
import {
  addRoundChange, addStage, changesOf, connect, courtsOf, deleteStage, earliestDay, makeFirst, moveRoundChange, placesOf, roundsOf, sendPlace, setCourts, setDay, setLosers, setMatches,
  setPoolSize, setType, targetsOf, type EditedFormat, type EditResult, type NewStageType,
} from "../formatEdit";
import { planFormat } from "../formatPlan";
import { sampleFormats } from "../sampleEvent";
import { courtsText } from "../courts";

const event = { bestOf: 3, pointsToWin: 25, pointsToWinLastGame: 15 };
const plans = (f: EditedFormat, teams = 16) => planFormat(f.stages, teams);
/** What the server would keep: every edit must give a format that can be saved. */
const saved = (f: EditedFormat) => { expect(stagesInput.safeParse(f.stages).error?.issues).toBeUndefined(); return f; };
const done = (r: EditResult) => { if ("problem" in r) throw new Error(r.problem); saved(r.format); return r; };
const add = (f: EditedFormat, key: string, type: NewStageType, from: string | null = null, teams = 16) => done(addStage(f, plans(f, teams), key, type, from));
const at = (f: EditedFormat, key: string) => f.stages.find((s) => s.key === key)!;
const links = (f: EditedFormat, key: string) => at(f, key).next.map((l) => `${l.place}${l.andBelow ? "+" : ""}>${l.to}`);
const none: EditedFormat = { stages: [], courts: [] };
const goldSilver: EditedFormat = { stages: sampleFormats.brackets.stages, courts: [] };

describe("adding and connecting stages", () => {
  it("sends half a pool to the first next stage and the rest to the second", () => {
    const pools = add(none, "p", "POOL_PLAY");
    expect(pools.said).toBe("Pools added.");
    const gold = add(pools.format, "g", "DOUBLE_ELIM", "p");
    expect(gold.said).toBe("Bracket added. 1st and 2nd from Pools go there.");
    const silver = add(gold.format, "s", "SINGLE_ELIM", "p");
    expect(at(silver.format, "s").name).toBe("Bracket 2");
    expect(links(silver.format, "p")).toEqual(["1>g", "2>g", "3>s", "4>s"]);
    expect(addStage(silver.format, plans(silver.format), "x", "POOL_PLAY", "p")).toEqual({ problem: "Every place in Pools already goes somewhere. Change one in its settings first." });
  });

  it("sends on a bracket's finalists, then everyone else", () => {
    let f = add(none, "a", "SINGLE_ELIM").format;
    f = add(f, "b", "SINGLE_ELIM", "a").format;
    f = add(f, "c", "SINGLE_ELIM", "a").format;
    expect(links(f, "a")).toEqual(["1>b", "2>b", "3+>c"]);
  });

  it("plays a stage after the ones that feed it, on the same day or later", () => {
    let f = add(add(add(none, "a", "POOL_PLAY").format, "b", "SINGLE_ELIM").format, "c", "POOL_PLAY", "a").format;
    f = setDay(f, ["c"], 2).format;
    const joined = done(connect(f, plans(f), "c", "b"));
    expect(joined.said).toBe("1st and 2nd from Pools 2 go to Bracket.");
    expect(joined.format.stages.map((s) => [s.key, s.day])).toEqual([["a", 1], ["c", 2], ["b", 2]]);
    expect(targetsOf(joined.format.stages, "b")).toEqual([]);
    expect(connect(joined.format, plans(joined.format), "b", "c")).toEqual({ problem: "Pools 2 is played before Bracket, so teams can’t go back to it." });
    expect(connect(joined.format, plans(joined.format), "c", "a")).toHaveProperty("problem", "Pools is the first stage, so its teams come from registration.");
  });

  it("only sends teams on to a later round", () => {
    expect(targetsOf(goldSilver.stages, "gold")).toEqual([]);
    expect(connect(goldSilver, plans(goldSilver), "gold", "silver")).toEqual({ problem: "Gold bracket and Silver bracket are in the same round, so teams can’t go from one to the other." });
    const longer = add(goldSilver, "last", "SINGLE_ELIM", "gold").format;
    expect(targetsOf(longer.stages, "silver").map((s) => s.key)).toEqual(["last"]);
    expect(targetsOf(longer.stages, "pools").map((s) => s.key)).toEqual(["gold", "silver", "last"]);
    expect(connect(longer, plans(longer), "last", "silver")).toEqual({ problem: "Silver bracket is in an earlier round than Bracket, so teams can’t go back to it." });
    // On another day it is another round, and a stage nothing feeds has none yet.
    expect(targetsOf(setDay(goldSilver, ["silver"], 2).format.stages, "gold").map((s) => s.key)).toEqual(["silver"]);
    const alone = sendPlace(sendPlace(goldSilver, "pools", 3, null), "pools", 4, null);
    expect(targetsOf(alone.stages, "gold").map((s) => s.key)).toEqual(["silver"]);
  });

  it("connects two stages once", () => {
    const some = sendPlace(goldSilver, "pools", 2, null);
    expect(connect(some, plans(some), "pools", "gold")).toEqual({ problem: "Pools already goes to Gold bracket. Change which teams go there in its settings." });
  });

  it("changes one place, deletes a stage with its links, and starts from another", () => {
    const moved = saved(sendPlace(goldSilver, "pools", 4, null));
    expect(links(moved, "pools")).toEqual(["1>gold", "2>gold", "3>silver"]);
    const without = saved(deleteStage({ ...moved, courts: [{ key: "gold", courtIds: ["c1"] }] }, "gold"));
    expect(links(without, "pools")).toEqual(["3>silver"]);
    expect(without.courts).toEqual([]);
    const cut = deleteStage(goldSilver, "pools");
    expect(saved(makeFirst(cut, "silver")).stages.map((s) => s.key)).toEqual(["silver", "gold"]);
    // The samples are shared, so an edit must leave them alone.
    expect(sampleFormats.brackets.stages[0]!.next).toHaveLength(4);
  });
});

describe("a stage's settings", () => {
  it("drops the places smaller pools don't have", () => {
    expect(links(saved(setPoolSize(goldSilver, ["pools"], 3)), "pools")).toEqual(["1>gold", "2>gold", "3>silver"]);
    // 9 teams in pools of up to 4 make pools of 3, but a linked place stays to be seen.
    const small = { ...goldSilver.stages[0]!, next: [] };
    expect(placesOf(small, planFormat([small], 9).get("pools")!)).toEqual([1, 2, 3]);
  });

  it("moves later stages along with a day", () => {
    const { format, said } = setDay(goldSilver, ["pools"], 2);
    saved(format);
    expect(format.stages.map((s) => s.day)).toEqual([2, 2, 2]);
    expect(said).toBe("Gold bracket and Silver bracket moved to day 2 too, since teams come from Pools.");
    expect(earliestDay(format.stages, ["gold"])).toBe(2);
    expect(earliestDay(format.stages, ["pools", "gold"])).toBe(1);
  });

  it("keeps what still makes sense when the type changes", () => {
    const single = saved(setType(goldSilver, ["silver"], "DOUBLE_ELIM"));
    expect(at(single, "silver").matchFormat!.rounds).toMatchObject([{ side: "winners", roundsFromEnd: 2 }]);
    const back = saved(setType(single, ["silver", "gold"], "SINGLE_ELIM"));
    expect(at(back, "silver").matchFormat!.rounds).toMatchObject([{ roundsFromEnd: 1 }]);
    expect(at(back, "gold").matchFormat!.losers).toBeUndefined();
    const pools = saved(setType(goldSilver, ["silver"], "POOL_PLAY"));
    expect(at(pools, "silver")).toMatchObject({ poolSize: 4, matchFormat: { sets: 1, pointsToWin: 28 } });
    const two = setMatches(goldSilver, event, [{ key: "pools", part: "main" }], { sets: 2 });
    expect(at(saved(two), "pools").matchFormat).toEqual({ sets: 2, pointsToWin: 21 });
    expect(at(saved(setType(two, ["pools"], "SINGLE_ELIM")), "pools")).toMatchObject({ poolSize: null, next: [], matchFormat: { sets: 3, pointsToWin: 21 } });
  });

  it("writes out the event's match format before changing part of it", () => {
    const plain: EditedFormat = { ...none, stages: [{ ...(at(goldSilver, "gold") as StageFormat), matchFormat: null }] };
    const f = saved(setMatches(plain, event, [{ key: "gold", part: "main" }], { pointsToWin: 21 }));
    expect(at(f, "gold").matchFormat).toEqual({ sets: 3, pointsToWin: 21, pointsToWinLastGame: 15 });
    const losers = setMatches(setLosers(f, event, ["gold"], true), event, [{ key: "gold", part: "losers" }], { sets: 3 });
    expect(at(saved(losers), "gold").matchFormat!.losers).toEqual({ sets: 3, pointsToWin: 28, pointsToWinLastGame: 15 });
    expect(at(setLosers(losers, event, ["gold"], false), "gold").matchFormat!.losers).toBeUndefined();
  });

  it("changes the format from a round on, in brackets of different sizes", () => {
    const plan = plans(goldSilver);
    const gold = at(goldSilver, "gold");
    expect(roundsOf(gold, plan.get("gold")!).map((r) => r.name)).toEqual(["Grand final", "Winners final", "Winners semifinals", "Losers final", "Losers semifinal", "Losers round 2"]);
    expect(roundsOf(at(goldSilver, "silver"), plan.get("silver")!).map((r) => r.name)).toEqual(["Final", "Semifinals"]);
    const final = { side: "winners", roundsFromEnd: 0 } as const;
    const f = saved(addRoundChange(goldSilver, event, [{ key: "gold", round: final }, { key: "silver", round: final }]));
    expect(at(f, "gold").matchFormat!.rounds).toEqual([{ ...final, sets: 5, pointsToWin: 21, pointsToWinLastGame: 15 }]);
    expect(changesOf(at(f, "silver"), plan.get("silver")!).map((r) => r.name)).toEqual(["Semifinals", "Final"]);
    const longer = saved(setMatches(f, event, [{ key: "gold", part: final }], { pointsToWin: 25 }));
    expect(at(longer, "gold").matchFormat).toMatchObject({ pointsToWin: 21, rounds: [{ pointsToWin: 25 }] });
    const moved = saved(moveRoundChange(longer, [{ key: "gold", from: final, to: { side: "losers", roundsFromEnd: 1 } }]));
    expect(at(moved, "gold").matchFormat!.rounds).toMatchObject([{ side: "losers", roundsFromEnd: 1, pointsToWin: 25 }]);
    expect(at(moveRoundChange(moved, [{ key: "gold", from: { side: "losers", roundsFromEnd: 1 }, to: null }]), "gold").matchFormat).not.toHaveProperty("rounds");
  });

  it("uses all of the event's courts until some are chosen", () => {
    const all = ["c1", "c2", "c3"];
    const f = setCourts(goldSilver, all, ["pools", "gold"].map((key) => ({ key, courtIds: ["c1", "c3"] })));
    expect(courtsOf(f, all, "gold")).toEqual(["c1", "c3"]);
    expect(courtsOf(f, all, "silver")).toEqual(all);
    expect(setCourts(f, all, ["pools", "gold"].map((key) => ({ key, courtIds: all }))).courts).toEqual([]);
    expect([["Court 1", "Court 2", "Court 3"], ["Court 1", "Court 3"], ["Court 1", "Court 3", "Net 2"]].map(courtsText)).toEqual(["Courts 1 to 3", "Court 1 and Court 3", "3 courts"]);
  });
});
