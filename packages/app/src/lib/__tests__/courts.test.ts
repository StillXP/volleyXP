import { describe, expect, it } from "vitest";
import { byName, countCourts, listOf, nextCourtNames, sharedCourts, surfaceLabel } from "../courts";
import { streamLink } from "../streamLink";

it("numbers new courts on from the highest", () => {
  expect(nextCourtNames([], "Court", 2)).toEqual(["Court 1", "Court 2"]);
  expect(nextCourtNames(["Court 1", "Court 9", "Court A", "Courtside 12"], "Court", 1)).toEqual(["Court 10"]);
});

it("reads court names and lists as people do", () => {
  expect(["Court 10", "Court 9"].map((name) => ({ name })).sort(byName).map((c) => c.name)).toEqual(["Court 9", "Court 10"]);
  expect([listOf(["A"]), listOf(["A", "B"]), listOf(["A", "B", "C"])]).toEqual(["A", "A and B", "A, B and C"]);
  expect([countCourts(1), countCourts(0), surfaceLabel("sand"), surfaceLabel("Turf")]).toEqual(["1 court", "0 courts", "Sand", "Turf"]);
});

it("finds courts two events use on the same day", () => {
  const event = (firstDay: number, days: number, ...courtIds: string[]) => ({ name: "", firstDay, days, courtIds });
  expect(sharedCourts([event(1, 1, "a", "b"), event(2, 1, "a")])).toEqual([]);
  expect(sharedCourts([event(1, 2, "a", "b"), event(2, 1, "a"), event(2, 1, "c")])).toEqual([{ day: 2, courtIds: ["a"] }]);
});

describe("streamLink", () => {
  it.each([
    ["https://youtube.com/live", "https://youtube.com/live"],
    [" twitch.tv/volley ", "https://twitch.tv/volley"],
    ["http://example.com", "http://example.com"],
    ["", null],
    ["youtube", null],
    ["javascript:alert(1)", null],
    ["mailto:me@example.com", null],
    ["https://", null],
  ])("reads %j as %j", (typed, link) => {
    expect(streamLink(typed)).toBe(link);
  });
});
