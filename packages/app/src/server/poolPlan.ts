import { poolSize } from "@volleyxp/core";

export interface PlannedPool {
  name: string;
  /** In seed order. */
  teamIds: string[];
  /** Every pair once, in the order to play them. */
  matches: { team1Id: string; team2Id: string }[];
}

/** "Pool A" to "Pool Z", or numbers when there are more pools than letters. */
const poolName = (index: number, count: number) => `Pool ${count <= 26 ? String.fromCharCode(65 + index) : index + 1}`;

/**
 * Every pair of a pool's teams once, a round at a time, so a team plays at most once a
 * round and rests are even. The top seed meets the lowest first and the second seed last.
 */
export function roundRobin(teamIds: string[]): { team1Id: string; team2Id: string }[] {
  // An odd pool gets an empty place, and whoever meets it sits the round out.
  let order: (string | null)[] = teamIds.length % 2 ? [...teamIds, null] : [...teamIds];
  const seed = new Map(teamIds.map((id, i) => [id, i]));
  const matches: { team1Id: string; team2Id: string }[] = [];
  for (let round = 1; round < order.length; round++) {
    for (let i = 0; i < order.length / 2; i++) {
      const pair = [order[i], order[order.length - 1 - i]];
      const [a, b] = pair;
      if (!a || !b) continue;
      const [team1Id, team2Id] = seed.get(a)! < seed.get(b)! ? [a, b] : [b, a];
      matches.push({ team1Id, team2Id });
    }
    // The first place stays put while the rest move round one.
    order = [order[0]!, order.at(-1)!, ...order.slice(1, -1)];
  }
  return matches;
}

/** How many pools it takes to keep each to at most `size` teams, or why that can't work. */
export function poolCount(teams: number, size: number): { count: number } | { problem: string } {
  if (teams < 2) return { problem: "Pools need at least 2 teams" };
  if (size > poolSize.max) return { problem: `A pool holds at most ${poolSize.max} teams` };
  const count = Math.ceil(teams / size);
  if (Math.floor(teams / count) < 2) return { problem: "That would leave a team alone in its pool. Allow more teams in each pool." };
  return { count };
}

/**
 * Deals teams, given in seed order, into pools back and forth (A B C, C B A), so each gets
 * an even mix. A row slides along when teams would meet someone from their last pool
 * again, which `groupOf` names, as far as it can.
 */
export function planPools(teamIds: string[], count: number, groupOf: (teamId: string) => string | null = () => null): PlannedPool[] {
  const pools: string[][] = Array.from({ length: count }, () => []);
  for (let row = 0; row * count < teamIds.length; row++) {
    const teams = teamIds.slice(row * count, (row + 1) * count);
    const poolFor = (i: number, slide: number) => {
      const place = (i + slide) % count;
      return pools[row % 2 ? count - 1 - place : place]!;
    };
    const rematches = (slide: number) =>
      teams.filter((id, i) => groupOf(id) !== null && poolFor(i, slide).some((other) => groupOf(other) === groupOf(id))).length;
    // Sliding a part-filled last row would change which pools are the bigger ones.
    const slides = Array.from({ length: teams.length === count ? count : 1 }, (_, slide) => ({ slide, again: rematches(slide) }));
    const { slide } = slides.reduce((best, next) => (next.again < best.again ? next : best));
    teams.map((id, i) => [id, poolFor(i, slide)] as const).forEach(([id, pool]) => pool.push(id));
  }
  return pools.map((ids, i) => ({ name: poolName(i, count), teamIds: ids, matches: roundRobin(ids) }));
}
