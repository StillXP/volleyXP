import { describe, expect, it } from "vitest";
import { homeListPollInterval, homeSections, listedBadge, listedFact, type ListedTournament } from "../homePage";

const event = (more: Partial<ListedTournament["events"][number]> = {}) => ({ name: "Coed", state: "open" as const, entryCap: 16, teams: 10, ...more });
const listed = (id: string, more: Partial<ListedTournament> = {}): ListedTournament => ({
  id, name: id, image: null, state: "open", past: false, startDate: "2027-06-19", endDate: null, venue: null, events: [event()], playing: 0, ...more,
});

describe("homeSections", () => {
  const all = [
    listed("old", { state: "completed", past: true, startDate: "2027-05-02" }),
    listed("recent", { state: "completed", past: true, startDate: "2027-05-31" }),
    listed("later", { startDate: "2027-09-04", venue: "Harbor Courts" }),
    listed("undated", { startDate: null }),
    listed("sooner", { startDate: "2027-07-10" }),
    listed("on", { state: "live" }),
  ];
  const ids = (query?: string) => Object.values(homeSections(all, query)).map((s) => s.map((t) => t.id));

  it("puts what is on apart, then the soonest first, then the latest over first", () => {
    expect(ids()).toEqual([["on"], ["sooner", "later", "undated"], ["recent", "old"]]);
  });
  it("finds by name or venue, whatever the case", () => {
    expect(ids("  HARBOR ")).toEqual([[], ["later"], []]);
    expect(ids("ol")).toEqual([[], [], ["old"]]);
    expect(ids("nothing")).toEqual([[], [], []]);
  });
});

describe("listedFact", () => {
  const fact = (more: Partial<ListedTournament>) => listedFact(listed("t", more));
  it("counts matches while they are played, or teams between them", () => {
    expect(fact({ state: "live", playing: 4 })).toBe("4 matches being played");
    expect(fact({ state: "live", playing: 1 })).toBe("1 match being played");
    expect(fact({ state: "live" })).toBe("10 teams");
  });
  it("counts the spots left in the events that are open", () => {
    expect(fact({ events: [event(), event({ teams: 13 }), event({ state: "closed", teams: 0 })] })).toBe("9 spots left");
    expect(fact({ events: [event({ teams: 15 })] })).toBe("1 spot left");
    // One over its limit doesn't take spots from another.
    expect(fact({ events: [event({ teams: 18 }), event({ teams: 14 })] })).toBe("2 spots left");
    expect(fact({ events: [event({ teams: 16 })] })).toBe("Every open event is full");
    expect(fact({ events: [event(), event({ entryCap: null, teams: 1 })] })).toBe("11 teams signed up");
  });
  it("says why nobody can sign up", () => {
    expect(fact({ state: "upcoming", events: [event({ state: "published" })] })).toBe("Registration isn’t open yet");
    expect(fact({ state: "upcoming", events: [event({ state: "published" }), event({ state: "closed" })] })).toBe("Registration closed");
  });
  it("counts the teams of one that is over", () => {
    expect(fact({ past: true, state: "completed", events: [event(), event()] })).toBe("20 teams");
  });
});

it("gives a past tournament no badge", () => {
  expect(listedBadge({ state: "live", past: false })?.label).toBe("Live");
  expect(listedBadge({ state: "completed", past: true })).toBeNull();
});

it("checks again only while something isn't over", () => {
  expect(homeListPollInterval(undefined)).toBe(false);
  expect(homeListPollInterval([listed("a", { past: true })])).toBe(false);
  expect(homeListPollInterval([listed("a")])).toBeGreaterThan(0);
});
