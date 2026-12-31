import { describe, expect, it } from "vitest";
import { clockAt, clockOptions, clocksDiffer, clockText, daysAfter, isTimeZone, momentAt, sameClock, zoneName, zoneOptions } from "../venueTime";

const chicago = "America/Chicago";

describe("times on the venue's clock", () => {
  it("are kept as moments and read back the same", () => {
    expect(momentAt("2027-06-19", 540, chicago).toISOString()).toBe("2027-06-19T14:00:00.000Z");
    expect(clockAt("2027-06-19T14:00:00Z", chicago)).toEqual({ day: "2027-06-19", minute: 540 });
    expect(momentAt("2027-06-19", 540, "Asia/Kolkata").toISOString()).toBe("2027-06-19T03:30:00.000Z");
    // Past midnight is the next day.
    expect(clockAt(momentAt("2027-06-19", 1500, chicago), chicago)).toEqual({ day: "2027-06-20", minute: 60 });
    expect(daysAfter("2027-06-19", momentAt("2027-06-19", 1500, chicago), chicago)).toBe(1);
  });

  it("are right on the days the clocks change", () => {
    for (const day of ["2027-03-14", "2027-11-07"]) for (const minute of [0, 60, 200, 540, 1435]) expect(clockAt(momentAt(day, minute, chicago), chicago)).toEqual({ day, minute });
  });

  it("stay the same by the clock on another day or in another zone", () => {
    const nine = momentAt("2027-03-13", 540, chicago);
    expect(clockAt(sameClock(nine, chicago, chicago, 1), chicago)).toEqual({ day: "2027-03-14", minute: 540 });
    expect(clockAt(sameClock(nine, chicago, "America/Denver"), "America/Denver")).toEqual({ day: "2027-03-13", minute: 540 });
  });

  it("read as 12-hour times, with one between two of the choices added to them", () => {
    expect([0, 540, 720, 1439, 1500].map(clockText)).toEqual(["12:00 AM", "9:00 AM", "12:00 PM", "11:59 PM", "1:00 AM"]);
    expect(clockOptions()).toHaveLength(288);
    expect(clockOptions(null, 541).map((o) => o.label).slice(108, 111)).toEqual(["9:00 AM", "9:01 AM", "9:05 AM"]);
  });

  it("know the zones", () => {
    expect([chicago, "Nowhere/Else"].map(isTimeZone)).toEqual([true, false]);
    expect(zoneName(chicago)).toBe("Central Time");
    expect(zoneOptions().find((z) => z.value === chicago)?.label).toBe("Central Time (Chicago)");
    expect(clocksDiffer(chicago, "America/Denver")).toBe(true);
    expect(clocksDiffer(chicago, "America/Winnipeg", new Date("2020-06-01T12:00:00Z"))).toBe(false);
  });
});
