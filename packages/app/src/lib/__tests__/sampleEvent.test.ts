import { describe, expect, it } from "vitest";
import { stagesInput } from "../eventFormat";
import {
  fillSample, moveSampleSeed, playSampleRound, removeSampleTeam, sampleFilled, sampleFinished, sampleFormats, sampleIncoming, sampleLocked,
  sampleName, sampleWinner, startSample, type SampleEvent, type SampleFormatId,
} from "../sampleEvent";

const stage = (e: SampleEvent, id: string) => e.stages.find((s) => s.id === id)!;
const finish = (e: SampleEvent, id: string) => {
  let rounds = 0;
  for (; !sampleFinished(stage(e, id)); rounds++) {
    if (rounds > 20) throw new Error(`${id} never finishes`);
    e = playSampleRound(e, id);
  }
  return { e, rounds };
};

describe("the sample event", () => {
  it("plays each pool in three rounds of two matches", () => {
    const start = fillSample(startSample(), "pools");
    expect(stage(start, "pools").pools).toHaveLength(4);
    expect(stage(playSampleRound(start, "pools"), "pools").matches.filter((m) => m.status === "COMPLETED")).toHaveLength(8);
    expect(finish(start, "pools").rounds).toBe(3);
  });

  it.each([1, 2, 3, 4, 5])("goes from pools to two winners (run %i)", (run) => {
    let { e } = finish(fillSample(startSample(run), "pools"), "pools");
    for (const id of ["gold", "silver"]) {
      const { teams } = sampleIncoming(e, id);
      expect(teams).toHaveLength(8);
      e = finish(fillSample(e, id), id).e;
      expect(teams.map((t) => t.name)).toContain(sampleWinner(stage(e, id)));
      expect(stage(e, id).matches.every((m) => m.status === "COMPLETED")).toBe(true);
    }
  });

  it.each(Object.keys(sampleFormats) as SampleFormatId[])("has a %s format an event could save, which plays to the end", (id) => {
    const { stages, text } = sampleFormats[id];
    expect(stagesInput.parse(stages)).toEqual(stages);
    expect(text).toHaveLength(stages.length);
    let e = startSample(1, id);
    expect(sampleLocked(e)).toBe(false);
    for (const { key } of stages) e = finish(fillSample(e, key), key).e;
    expect(e.stages.every(sampleFinished)).toBe(true);
    expect(sampleLocked(e)).toBe(true);
  });

  it("gives a removed team's place to the longest waiting, seeded last", () => {
    const start = startSample();
    const after = removeSampleTeam(moveSampleSeed(start, start.teams[4]!, 1), start.teams[0]!);
    expect(after.teams).toHaveLength(16);
    expect(after.teams[0]).toBe(start.teams[4]);
    expect(sampleName(after.teams.at(-1)!)).toBe("Late Hits");
    expect(after.waiting.map(sampleName)).toEqual(["Rain Delay", "Shank You"]);
  });

  it("keeps the brackets empty until the pools finish", () => {
    const start = fillSample(startSample(), "pools");
    expect(sampleIncoming(start, "gold")).toEqual({ waitingFor: ["Pools"], teams: [] });
    expect(sampleFilled(stage(start, "gold"))).toBe(false);
  });
});
