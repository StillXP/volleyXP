import { describe, expect, it } from "vitest";
import { dayOptions, teamLimit, teamSizeOptions } from "../eventChoices";

const weekend = { startDate: "2027-06-18", endDate: "2027-06-20" };

describe("dayOptions", () => {
  it("offers the tournament's days, and as many as are left", () => {
    const { first, days, tooLong } = dayOptions(weekend, 2, 1)!;
    expect(first!.map((d) => d.label)).toEqual(["Fri, Jun 18", "Sat, Jun 19", "Sun, Jun 20"]);
    expect(days.map((d) => d.label)).toEqual(["1 day", "2 days"]);
    expect(tooLong).toBe(false);
  });

  it("keeps an event that no longer fits, and says so", () => {
    const { first, days, tooLong } = dayOptions({ startDate: "2027-06-18", endDate: null }, 2, 3)!;
    expect([first!.length, days.length, tooLong]).toEqual([2, 3, true]);
  });

  it("has nothing to choose on a one-day tournament, and no first day without dates", () => {
    expect(dayOptions({ startDate: "2027-06-18", endDate: "2027-06-18" }, 1, 1)).toBeNull();
    const undated = dayOptions({ startDate: null, endDate: null }, 1, 1)!;
    expect([undated.first, undated.days.length]).toEqual([null, 7]);
  });
});

it("reads a team limit", () => {
  expect(["16", " 24 ", "1", "513", "", "8.5", "abc"].map(teamLimit)).toEqual([16, 24, null, null, null, null, null]);
});

it("offers the usual team sizes, and one that is already in use", () => {
  expect(teamSizeOptions().map((o) => o.label)).toEqual(["2 (doubles)", "3 (triples)", "4 (quads)", "6 (sixes)"]);
  expect(teamSizeOptions(5).map((o) => o.label)).toContain("5");
});
