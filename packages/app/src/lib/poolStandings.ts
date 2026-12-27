export interface StandingTeam {
  teamId: string;
  name: string;
  /** Its seed in the pool. */
  seed: number | null;
}

export interface StandingMatch {
  status: "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  team1Id: string | null;
  team2Id: string | null;
  winnerId: string | null;
  games: { team1Score: number; team2Score: number; winnerId: string | null }[];
}

export interface Standing extends StandingTeam {
  /** From 1. Two teams never share one, since their seeds decide in the end. */
  rank: number;
  wins: number;
  losses: number;
  /** Matches that ended 1-1, which only two-set matches can. */
  draws: number;
  setsWon: number;
  setsLost: number;
  pointsWon: number;
  pointsLost: number;
}

/** Share of sets won, which orders teams just as won over lost does but works with none lost. */
const setShare = (s: Standing) => (s.setsWon + s.setsLost === 0 ? 0.5 : s.setsWon / (s.setsWon + s.setsLost));

/**
 * Ranks a pool: match wins (a draw is half of one), then set ratio, then point
 * difference, then seed. Only finished matches count, so a set in play moves nobody. A
 * forfeit is a win and a loss, with whatever sets had been finished.
 */
export function poolStandings(teams: StandingTeam[], matches: StandingMatch[]): Standing[] {
  const rows = new Map<string, Standing>(
    teams.map((t) => [t.teamId, { ...t, rank: 0, wins: 0, losses: 0, draws: 0, setsWon: 0, setsLost: 0, pointsWon: 0, pointsLost: 0 }])
  );
  for (const m of matches) {
    if (m.status !== "COMPLETED") continue;
    const sides = [
      { row: rows.get(m.team1Id ?? ""), id: m.team1Id, own: "team1Score", other: "team2Score" },
      { row: rows.get(m.team2Id ?? ""), id: m.team2Id, own: "team2Score", other: "team1Score" },
    ] as const;
    for (const { row, id, own, other } of sides) {
      if (!row) continue;
      if (!m.winnerId) row.draws += 1;
      else if (m.winnerId === id) row.wins += 1;
      else row.losses += 1;
      for (const g of m.games) {
        if (!g.winnerId) continue;
        if (g.winnerId === id) row.setsWon += 1;
        else row.setsLost += 1;
        row.pointsWon += g[own];
        row.pointsLost += g[other];
      }
    }
  }
  return [...rows.values()]
    .sort(
      (a, b) =>
        b.wins + b.draws / 2 - (a.wins + a.draws / 2) ||
        setShare(b) - setShare(a) ||
        b.pointsWon - b.pointsLost - (a.pointsWon - a.pointsLost) ||
        (a.seed ?? Infinity) - (b.seed ?? Infinity) ||
        a.name.localeCompare(b.name) ||
        a.teamId.localeCompare(b.teamId)
    )
    .map((row, i) => ({ ...row, rank: i + 1 }));
}

/** A pool is finished once every match has been played or cancelled. */
export const poolFinished = (matches: Pick<StandingMatch, "status">[]) =>
  matches.length > 0 && matches.every((m) => m.status === "COMPLETED" || m.status === "CANCELLED");

/** Pool names in reading order, so Pool 10 comes after Pool 9. */
export const byPoolName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "en", { numeric: true });
