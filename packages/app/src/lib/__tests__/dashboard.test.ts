import { describe, expect, it } from "vitest";
import { byNextUp, dashboardPollInterval, isPast, pastText, placeText, recordSpoken, recordText, resultText, runEventBadge, runEventHref, runEventText, teamDetail, teamNews, whenWhere, type MyTournaments, type PlayingTeam, type RunEvent } from "../dashboard";

const event = (over: Partial<RunEvent> = {}): RunEvent => ({
  id: "e1", name: "Men’s Open", teamSize: 2, entryCap: 16, status: "REGISTRATION", state: "open", firstDay: 1, stages: [], teams: 16, waiting: 3, winner: null, now: null, confirm: null, ...over,
});
const team = (over: Partial<PlayingTeam> = {}): PlayingTeam => ({
  id: "t1", name: "Webb/Lopez", state: "live", line: null, players: 2, teammates: ["Theo Lopez"], event: { id: "e1", name: "Men’s Open", teamSize: 2 },
  tournament: "Harbor Nights", startDate: "2027-06-19", endDate: "2027-06-19", venue: "Harbor Courts", match: null, record: { wins: 0, losses: 0, draws: 0 }, ...over,
});

describe("an organizer's events", () => {
  it("asks for the teams moving on to be confirmed, and leads there", () => {
    const e = event({ status: "IN_PROGRESS", state: "live", confirm: { stageId: "s2", from: ["Pools"], teams: 8, problem: false } });
    expect(runEventText(e)).toBe("Pools finished. Confirm the 8 teams moving on.");
    expect(runEventBadge(e, "live")).toEqual({ label: "Needs you", tone: "warning" });
    expect(runEventHref(e)).toBe("/event/e1/manage/format/s2");
    expect(runEventText({ ...e, confirm: { stageId: "s2", from: ["Pools", "Play-in"], teams: 1, problem: true } })).toBe("Pools and Play-in finished. Check the 1 team moving on.");
  });

  it("otherwise says how far each has got", () => {
    expect(runEventText(event())).toBe("16 of 16 teams signed up · 3 on the waitlist");
    expect(runEventBadge(event(), "open").label).toBe("Full");
    expect(runEventBadge(event({ teams: 11 }), "open").label).toBe("5 spots left");
    expect(runEventBadge(event({ state: "draft", status: "DRAFT" }), "draft").label).toBe("Draft");
    expect(runEventHref(event())).toBe("/event/e1/manage/format");
  });
});

describe("tournaments", () => {
  it("are past once completed, cancelled, or their day went by without them starting", () => {
    expect([isPast("completed", false), isPast("cancelled", false), isPast("open", true), isPast("upcoming", true)]).toEqual([true, true, true, true]);
    expect([isPast("live", true), isPast("draft", true), isPast("open", false)]).toEqual([false, false, false]);
  });

  it("come live first, then soonest, then with no dates", () => {
    const t = (id: string, state: "live" | "open" | "draft", startDate: string | null) => ({ id, state, startDate });
    expect([t("none", "draft", null), t("later", "open", "2027-09-04"), t("soon", "open", "2027-07-01"), t("live", "live", "2027-08-01")].sort(byNextUp).map((x) => x.id)).toEqual(["live", "soon", "later", "none"]);
  });

  it("say when and where", () => {
    expect(whenWhere({ startDate: null, endDate: null, venue: null })).toBe("No dates yet");
    expect(whenWhere({ startDate: "2027-06-19", endDate: "2027-06-20", venue: "Ocean Beach" })).toBe("Jun 19 to 20, 2027 · Ocean Beach");
    expect(pastText({ id: "t", name: "T", cancelled: true, startDate: "2027-05-31", endDate: null, events: 1, teams: 24 })).toBe("Cancelled · May 31, 2027 · 1 event · 24 teams");
  });
});

describe("teams", () => {
  it("say who is on them", () => {
    expect(teamDetail(team())).toBe("with Theo Lopez");
    const quads = { event: { id: "e", name: "Quads", teamSize: 4 }, teammates: ["A", "B", "C"] };
    expect(teamDetail(team({ ...quads, players: 4 }))).toBe("4 players");
    expect(teamDetail(team({ ...quads, players: 3, state: "registered" }))).toBe("3 of 4 players");
  });

  it("say what is next", () => {
    const match = { round: "Winners semifinal", opponent: "Kim/Alvarez", live: false };
    expect(teamNews(team({ match }))).toBe("Next match: vs Kim/Alvarez · Winners semifinal");
    expect(teamNews(team({ match: { ...match, live: true } }))).toBe("Playing now: vs Kim/Alvarez · Winners semifinal");
    expect(teamNews(team({ match: { ...match, opponent: null } }))).toBe("Next match: Winners semifinal");
    expect(teamNews(team({ record: { wins: 3, losses: 1, draws: 0 } }))).toBe("3–1 so far");
    expect(teamNews(team())).toBe("Your matches aren’t set yet");
    expect(teamNews(team({ state: "waiting", line: 2 }))).toBe("2nd in line for a spot");
    expect(teamNews(team({ state: "registered" }))).toBe("Starts Sat, Jun 19");
    expect(teamNews(team({ state: "cancelled" }))).toBeNull();
  });
});

describe("results", () => {
  const result = { eventId: "e1", event: "Men’s Open", tournament: "Bay Bash", day: "2027-05-16", teammates: ["Theo Lopez"], place: 1, teams: 32, record: { wins: 6, losses: 1, draws: 0 } };
  it("give the date, the division and the teammates", () => {
    expect(resultText(result)).toBe("May 16, 2027 · Men’s Open · with Theo Lopez");
    expect(resultText({ ...result, day: null, teammates: [] })).toBe("Men’s Open");
  });

  it("always give the place as a number, out of the teams that played", () => {
    expect(placeText(result)).toBe("1st of 32");
    expect(placeText({ place: 13, teams: 16 })).toBe("13th of 16");
    expect(placeText({ place: null, teams: 16 })).toBe("16 teams");
  });

  it("add draws only when there are any", () => {
    expect(recordText(result.record)).toBe("6–1");
    expect(recordSpoken(result.record)).toBe("6 wins, 1 loss");
    expect(recordText({ wins: 5, losses: 0, draws: 1 })).toBe("5–0–1");
    expect(recordSpoken({ wins: 5, losses: 0, draws: 1 })).toBe("5 wins, 0 losses, 1 draw");
  });
});

it("checks again only while something can change", () => {
  const none: MyTournaments = { running: [], past: [], teams: [] };
  expect(dashboardPollInterval(undefined)).toBe(false);
  expect(dashboardPollInterval(none)).toBe(false);
  expect(dashboardPollInterval({ ...none, teams: [team()] })).toBe(15_000);
});
