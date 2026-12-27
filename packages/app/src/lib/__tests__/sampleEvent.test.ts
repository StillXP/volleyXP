import { describe, expect, it } from "vitest";
import { fillSample, playSampleRound, sampleFilled, sampleFinished, sampleIncoming, sampleWinner, startSample, type SampleEvent } from "../sampleEvent";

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
    const start = startSample();
    expect(stage(start, "pools").pools).toHaveLength(4);
    expect(stage(playSampleRound(start, "pools"), "pools").matches.filter((m) => m.status === "COMPLETED")).toHaveLength(8);
    expect(finish(start, "pools").rounds).toBe(3);
  });

  it.each([1, 2, 3, 4, 5])("goes from pools to two winners (run %i)", (run) => {
    let { e } = finish(startSample(run), "pools");
    for (const id of ["gold", "silver"]) {
      const { teams } = sampleIncoming(e, id);
      expect(teams).toHaveLength(8);
      e = finish(fillSample(e, id), id).e;
      expect(teams.map((t) => t.name)).toContain(sampleWinner(stage(e, id)));
      expect(stage(e, id).matches.every((m) => m.status === "COMPLETED")).toBe(true);
    }
  });

  it("keeps the brackets empty until the pools finish", () => {
    const start = startSample();
    expect(sampleIncoming(start, "gold")).toEqual({ waitingFor: ["Pools"], teams: [] });
    expect(sampleFilled(stage(start, "gold"))).toBe(false);
  });
});
