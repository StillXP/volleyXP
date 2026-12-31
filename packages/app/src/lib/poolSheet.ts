import type { PoolSheetMatch } from "@volleyxp/core";
import { judgeSets, scoreText } from "./scoreSheet";
import { wonByForfeit, type StageMatch } from "./stageView";

const timeOf = (time: string | Date) => new Date(time).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const playing = (m: StageMatch) => m.status === "IN_PROGRESS";
/** "Court 2, 2:00 PM", or as much of it as is known. */
const whereOf = (m: StageMatch) => (m.status === "CANCELLED" ? "Cancelled" : [m.court?.name, m.scheduledTime && timeOf(m.scheduledTime)].filter(Boolean).join(", "));

/** A match as Pool sheet takes it. */
export function sheetMatch(m: StageMatch): PoolSheetMatch {
  const detail = whereOf(m);
  return {
    matchId: m.id,
    team1Id: m.team1Id!,
    team2Id: m.team2Id!,
    status: m.status === "COMPLETED" ? "completed" : playing(m) ? "live" : "upcoming",
    // A live match shows the set being played: counted with the others, an unfinished set would look won.
    sets: (playing(m) ? m.games.slice(-1) : m.games).map((g) => [g.team1Score, g.team2Score]),
    ...(wonByForfeit(m) && { forfeitWinnerId: m.winnerId! }),
    ...(detail && { detail }),
  };
}

/** The matches to score in the order they need it: being played, still to come, then finished. */
export function scoringOrder(matches: StageMatch[]): StageMatch[] {
  const turn = (m: StageMatch) => (playing(m) ? 0 : m.status === "SCHEDULED" ? 1 : 2);
  return [...matches].sort((a, b) => turn(a) - turn(b));
}

/** How a match stands, in a line: "Live · 14–11 · Court 1", "Sand Dollars won 2–0 · 21–15, 21–18" */
export function matchLine(m: StageMatch): string {
  const sets = m.games.map((g) => `${g.team1Score}–${g.team2Score}`).join(", ");
  if (playing(m)) return ["Live", sets, m.court?.name].filter(Boolean).join(" · ");
  if (m.status !== "COMPLETED") return whereOf(m) || "Upcoming";
  const names: [string, string] = [m.team1?.name ?? "", m.team2?.name ?? ""];
  const judged = judgeSets(m.games, m.rules);
  const result = wonByForfeit(m) ? `${names[m.winnerId === m.team1Id ? 0 : 1]} won by forfeit` : "problem" in judged ? "Final" : scoreText(names, judged);
  return [result, sets].filter(Boolean).join(" · ");
}
