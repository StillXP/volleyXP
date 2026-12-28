import { describe, expect, it } from "vitest";
import { formatTemplateInput, stagesInput } from "../eventFormat";
import { applyTemplate, daysLeft, templateNamed, templateOf, type SizedFormat } from "../formatTemplates";
import { sampleFormats } from "../sampleEvent";

const rules = { bestOf: 3, pointsToWin: 25, pointsToWinLastGame: 15 };
const event: SizedFormat = { stages: sampleFormats.brackets.stages, courts: [{ key: "gold", courtIds: ["c1"] }], teamSize: 4, entryCap: 16, days: 1 };
const long = { ...templateOf("Weekend", event, rules), teamSize: 6, entryCap: 32, days: 3 };
long.stages = long.stages.map((s, i) => ({ ...s, day: i + 1 }));
let n = 0;
const apply = (template = long, now: SizedFormat = event, room = {}) => applyTemplate(template, now, { signed: 0, waiting: 0, mostDays: 3, ...room }, () => `new-${++n}`);

describe("saving a format as a template", () => {
  it("keeps the stages, links and sizes, and leaves courts out", () => {
    const saved = templateOf("  Pools to Gold ", event, rules);
    expect(formatTemplateInput.parse(saved)).toEqual(saved);
    expect(saved).toMatchObject({ name: "Pools to Gold", teamSize: 4, entryCap: 16, days: 1 });
    expect(saved).not.toHaveProperty("courts");
    expect(saved.stages[0]!.next.map((l) => l.to)).toEqual(["stage-2", "stage-2", "stage-3", "stage-3"]);
  });

  it("writes out how matches are played, and a limit for an event that has none", () => {
    const saved = templateOf("Plain", { ...event, entryCap: null, stages: event.stages.map((s) => ({ ...s, matchFormat: null })) }, rules);
    expect(saved.stages[0]!.matchFormat).toEqual({ sets: 3, pointsToWin: 25, pointsToWinLastGame: 15 });
    expect(saved.entryCap).toBe(16);
    expect(templateOf("Big", { ...event, entryCap: 900 }, rules).entryCap).toBe(512);
  });

  it("finds a template by its name in any case", () => {
    expect(templateNamed([long], " WEEKEND ")).toBe(long);
    expect(templateNamed([long], "Week")).toBeUndefined();
  });
});

describe("applying a template", () => {
  it("replaces the stages with new ones, and takes its sizes", () => {
    const { format, said } = apply();
    expect(stagesInput.safeParse(format.stages).success).toBe(true);
    expect(format.stages.every((s) => s.key.startsWith("new-"))).toBe(true);
    expect(format.stages.map((s) => s.day)).toEqual([1, 2, 3]);
    expect(format).toMatchObject({ courts: [], teamSize: 6, entryCap: 32, days: 3 });
    expect(said).toBe("Weekend applied. Undo brings back the old format. The event is now sixes, with up to 32 teams.");
    expect(apply(templateOf("Same", event, rules), { ...event, stages: [] }).said).toBe("Same applied.");
  });

  it("cuts its days to fit the tournament", () => {
    const { format, said } = apply(long, event, { mostDays: 2 });
    expect(format.days).toBe(2);
    expect(format.stages.map((s) => s.day)).toEqual([1, 2, 2]);
    expect(said).toContain("Its 3 days became 2, to fit the tournament.");
    expect(daysLeft({ startDate: "2027-06-18", endDate: "2027-06-20" }, 2)).toBe(2);
    expect(daysLeft({ startDate: "2027-06-18", endDate: null }, 3)).toBe(1);
    expect(daysLeft({ startDate: null, endDate: null }, 1)).toBe(31);
  });

  it("keeps the places and size of teams that signed up", () => {
    const { format, said } = apply({ ...long, entryCap: 8 }, event, { signed: 12, waiting: 2 });
    expect(format).toMatchObject({ teamSize: 4, entryCap: 12 });
    expect(said).toBe("Weekend applied. Undo brings back the old format. Players per team stayed at 4, since teams have signed up. The limit is 12 teams, since that many have signed up.");
  });

  it("says how many waiting teams a higher limit lets in", () => {
    expect(apply({ ...long, teamSize: 4 }, event, { signed: 16, waiting: 1 }).said).toContain("The limit is now 32 teams. 1 team moved up from the waitlist.");
    expect(apply({ ...long, entryCap: 18 }, event, { signed: 16, waiting: 5 }).said).toContain("2 teams moved up");
  });
});
