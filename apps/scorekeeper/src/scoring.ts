// Volleyball's rally scoring, worked out from the points entered. A score is
// never stored, only the points, so a score entered offline and synced later
// always adds up the same way on the device and on the server.

export type Side = 'home' | 'away';

export interface MatchFormat {
  /** Sets needed to win: 3 for best of five, 2 for best of three. */
  setsToWin: number;
  /** Points to win a set, such as 25. */
  setPoints: number;
  /** Points to win the deciding set, such as 15. */
  decidingSetPoints: number;
}

export const indoor: MatchFormat = { setsToWin: 3, setPoints: 25, decidingSetPoints: 15 };
export const beach: MatchFormat = { setsToWin: 2, setPoints: 21, decidingSetPoints: 15 };

/** One thing the scorer did. An undo takes back the last point that still counts. */
export type ScoreEvent =
  | { id: string; matchId: string; kind: 'point'; side: Side; at: number }
  | { id: string; matchId: string; kind: 'undo'; at: number };

export interface Score {
  /** Finished sets, home first. */
  sets: [number, number][];
  /** The set in play, home first. */
  current: [number, number];
  setsWon: [number, number];
  winner?: Side;
}

const index = (side: Side) => (side === 'home' ? 0 : 1);

// The points that still count, after undos.
export function countedPoints(events: readonly ScoreEvent[]): Side[] {
  const points: Side[] = [];
  for (const event of events) {
    if (event.kind === 'point') points.push(event.side);
    else points.pop();
  }
  return points;
}

export function scoreOf(events: readonly ScoreEvent[], format: MatchFormat): Score {
  const score: Score = { sets: [], current: [0, 0], setsWon: [0, 0] };
  for (const side of countedPoints(events)) {
    if (score.winner) break;
    score.current[index(side)] += 1;
    const deciding = score.setsWon[0] + score.setsWon[1] === format.setsToWin * 2 - 2;
    const target = deciding ? format.decidingSetPoints : format.setPoints;
    const [home, away] = score.current;
    if (Math.max(home, away) >= target && Math.abs(home - away) >= 2) {
      const won = home > away ? 0 : 1;
      score.sets.push([home, away]);
      score.setsWon[won] += 1;
      score.current = [0, 0];
      if (score.setsWon[won] === format.setsToWin) score.winner = won === 0 ? 'home' : 'away';
    }
  }
  return score;
}

/** Whether another point can be entered: not once the match has a winner. */
export const canScore = (score: Score) => score.winner === undefined;
