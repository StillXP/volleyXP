import { describe, expect, it } from "vitest";
import { fillSample, playSampleRound, sampleFinished, sampleStageData, setSampleScore, startSample, type SampleEvent } from "../sampleEvent";
import { canScore, finalPlaces, matchCards, matchName, nowAndNext, wonByForfeit, type StageMatch } from "../stageView";

const stage = (e: SampleEvent, id: string) => e.stages.find((s) => s.id === id)!;
const finish = (e: SampleEvent, id: string) => {
  while (!sampleFinished(stage(e, id))) e = playSampleRound(e, id);
  return e;
};
const pools = fillSample(startSample(), "pools");
const gold = fillSample(finish(pools, "pools"), "gold");

describe("a stage's page", () => {
  it("puts live matches first, then the next that is ready", () => {
    const data = sampleStageData(stage(gold, "gold"));
    expect(nowAndNext(data.matches)).toMatchObject({ now: [], next: { bracketKey: "r1-m1" } });
    const scored = setSampleScore(gold, "gold", "r1-m2", { sets: [{ team1Score: 3, team2Score: 1 }], forfeitWinnerId: null }) as SampleEvent;
    expect(nowAndNext(sampleStageData(stage(scored, "gold")).matches)).toMatchObject({ now: [{ bracketKey: "r1-m2" }], next: { bracketKey: "r1-m1" } });
  });

  it("names each match by its pool or round", () => {
    const name = (e: SampleEvent, id: string, key: string) => {
      const data = sampleStageData(stage(e, id));
      return matchName(stage(e, id).type, data.matches.find((m) => m.id === key)!, data);
    };
    expect(name(pools, "pools", "Pool B-0")).toBe("Pool B");
    expect(["r1-m1", "r2-m1", "gf-m1"].map((key) => name(gold, "gold", key))).toEqual(["Winners quarterfinal", "Winners semifinal", "Grand final"]);
  });

  it("has a card for every match, and the final places once a bracket is over", () => {
    for (const [e, id] of [[pools, "pools"], [gold, "gold"]] as const) {
      const data = sampleStageData(stage(e, id));
      expect([...matchCards(stage(e, id).type, data).keys()].sort()).toEqual(data.matches.map((m) => m.id).sort());
      expect(finalPlaces(stage(e, id).type, data)).toBeNull();
    }
    const over = stage(finish(gold, "gold"), "gold");
    const data = sampleStageData(over);
    const [winner, second] = finalPlaces(over.type, data)!;
    const final = data.matches.at(-1)!;
    expect(final.bracketKey).toBe("gf-m1");
    expect([winner, second].sort()).toEqual([final.team1!.name, final.team2!.name].sort());
  });

  it("knows a forfeit from a match won on its sets, and what can be scored", () => {
    const [played] = sampleStageData(stage(playSampleRound(pools, "pools"), "pools")).matches as [StageMatch];
    expect(wonByForfeit(played)).toBe(false);
    expect(wonByForfeit({ ...played, games: [] })).toBe(true);
    expect(canScore(played)).toBe(true);
    expect(canScore({ ...played, team2: null })).toBe(false);
  });
});
