import { describe, expect, it } from "vitest";
import { addDays, dayRange, daysBetween, shortDay, toDay } from "../days";
import { eventBadge, eventProgress, eventShape, formatSummary, type EventSummary } from "../eventSummary";

describe("days", () => {
  it("keep their day in every time zone", () => {
    expect(toDay("2027-06-18T00:00:00.000Z")).toBe("2027-06-18");
    expect(shortDay("2027-06-19")).toBe("Sat, Jun 19");
  });

  it.each([
    ["2027-06-18", null, "Jun 18, 2027"],
    ["2027-06-18", "2027-06-18", "Jun 18, 2027"],
    ["2027-06-18", "2027-06-20", "Jun 18 to 20, 2027"],
    ["2027-06-30", "2027-07-02", "Jun 30 to Jul 2, 2027"],
    ["2027-12-31", "2028-01-01", "Dec 31, 2027 to Jan 1, 2028"],
  ])("%s to %s reads %s", (first, last, text) => {
    expect(dayRange(first, last)).toBe(text);
  });

  it("add and count across months and clock changes", () => {
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(daysBetween("2027-03-13", "2027-03-15")).toBe(2);
  });
});

const event = (over: Partial<EventSummary> = {}): EventSummary => ({ name: "Coed Quads", teamSize: 4, entryCap: 16, status: "DRAFT", firstDay: 1, stages: [], teams: 0, winner: null, now: null, ...over });
const pools = { type: "POOL_PLAY" as const, matches: 24, done: 24 };
const bracket = { type: "DOUBLE_ELIM" as const, matches: 14, done: 14 };

describe("an event's summary", () => {
  it("says its format", () => {
    expect(formatSummary([])).toBe("No format yet");
    expect(formatSummary([bracket])).toBe("Double elimination");
    expect(formatSummary([pools, pools, pools, bracket, bracket])).toBe("3 pool stages, then 2 brackets");
    expect(formatSummary([pools, pools])).toBe("2 pool stages");
  });

  it("says its size, format and day", () => {
    expect(eventShape(event({ firstDay: 2, stages: [pools] }), "2027-06-18")).toBe("Quads · Round robin · Sat, Jun 19");
    expect(eventShape(event({ teamSize: 5 }), null)).toBe("5 per team · No format yet");
  });

  it.each<[string, Partial<EventSummary>, string]>([
    ["Draft", {}, "16 teams at most"],
    ["Draft", { entryCap: null }, "No team limit yet"],
    ["Published", { status: "PUBLISHED" }, "16 teams at most"],
    ["Registration open", { status: "REGISTRATION", teams: 11 }, "11 of 16 teams signed up"],
    ["Registration open", { status: "REGISTRATION", teams: 1, entryCap: null }, "1 team signed up"],
    ["Registration closed", { status: "SEEDING", teams: 16 }, "16 of 16 teams signed up"],
    ["Live", { status: "IN_PROGRESS", teams: 16, stages: [pools, { ...bracket, done: 12 }] }, "16 teams · 36 of 38 matches played"],
    ["Live", { status: "IN_PROGRESS", teams: 16, now: "Losers final", stages: [pools, { ...bracket, done: 12 }] }, "16 teams · 36 of 38 matches played · Losers final now"],
    ["Live", { status: "IN_PROGRESS", teams: 16, stages: [pools, { ...bracket, matches: 0, done: 0 }] }, "16 teams · 24 of 24 matches played"],
    ["Finished", { status: "IN_PROGRESS", teams: 16, winner: "Net Gains", stages: [pools, bracket] }, "16 teams · Won by Net Gains"],
  ])("%s: %j", (label, over, progress) => {
    expect(eventBadge(event(over)).label).toBe(label);
    expect(eventProgress(event(over))).toBe(progress);
  });
});
