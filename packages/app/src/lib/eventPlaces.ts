import { bracketExits, isPools, type FlowMatch, type FlowStage } from "./stageFlow";
import { byPoolName, poolFinished, poolStandings } from "./poolStandings";

// Where every team finished in a whole event, across all of its stages.

/** A stage with every link it has, not only those to one stage. */
export interface PlayedStage extends Pick<FlowStage, "id" | "type" | "pools" | "matches"> {
  next: { place: number; toStageId: string }[];
}

export interface EventRecord {
  wins: number;
  losses: number;
  draws: number;
}

/** A stage's teams from the best place down. Teams on one place went out together. Null when its results don't settle it. */
function stagePlaces({ type, pools, matches }: PlayedStage): { place: number; teams: string[] }[] | null {
  if (isPools(type)) {
    const ranked = [...pools].sort(byPoolName).map((p) => ({ teams: p.teams, matches: matches.filter((m) => m.poolId === p.id) }));
    if (!ranked.every((p) => poolFinished(p.matches))) return null;
    const rows = ranked.flatMap((p) => poolStandings(p.teams, p.matches));
    return [...new Set(rows.map((r) => r.rank))].sort((a, b) => a - b).map((place) => ({ place, teams: rows.filter((r) => r.rank === place).map((r) => r.teamId) }));
  }
  let ahead = 0;
  return bracketExits(matches)?.map((teams) => {
    const place = ahead + 1;
    ahead += teams.length;
    return { place, teams };
  }) ?? null;
}

const teamsIn = ({ pools, matches }: PlayedStage) => new Set([...pools.flatMap((p) => p.teams.map((t) => t.teamId)), ...matches.flatMap((m) => [m.team1Id, m.team2Id])].filter((id) => id !== null));

/**
 * Every team that played, with its place in the event: 1, 2, 3, 5, 9 and so on. Teams that
 * went out in the same round, or on the same place in their pools, share one. Those who
 * moved on finish ahead of those who didn't, and a better place leads to a better stage, so
 * a Silver bracket's winner comes right after the last of the Gold bracket. A place is null
 * when the results don't settle it, such as after a cancelled final. Stages are in order.
 */
export function eventPlaces(stages: PlayedStage[]): Map<string, number | null> {
  // The last stage each team played in is the one it finished in.
  const finishedIn = new Map(stages.flatMap((s) => [...teamsIn(s)].map((id) => [id, s.id] as const)));
  const places = new Map<string, number | null>();
  const visited = new Set<string>();
  const add = (teams: string[], settled = true) => {
    const place = settled ? places.size + 1 : null;
    for (const id of teams) places.set(id, place);
  };
  const visit = (stage: PlayedStage) => {
    if (visited.has(stage.id)) return;
    visited.add(stage.id);
    const stays = (id: string) => finishedIn.get(id) === stage.id;
    const groups = (stagePlaces(stage) ?? []).map((g) => ({ ...g, teams: g.teams.filter(stays) })).filter((g) => g.teams.length > 0);
    const links = [...stage.next].sort((a, b) => a.place - b.place);
    // A bracket can send only its lower places on, as to a consolation bracket.
    const firstToGo = links[0]?.place ?? Infinity;
    for (const g of groups) if (g.place < firstToGo) add(g.teams);
    for (const link of links) {
      const to = stages.find((s) => s.id === link.toStageId);
      if (to) visit(to);
    }
    for (const g of groups) if (g.place >= firstToGo) add(g.teams);
    add([...teamsIn(stage)].filter((id) => stays(id) && !places.has(id)), false);
  };
  stages.forEach(visit);
  return places;
}

/** A team's finished matches. A match with no winner is a draw, which only two sets can be. */
export function teamRecord(teamId: string, matches: Pick<FlowMatch, "status" | "team1Id" | "team2Id" | "winnerId">[]): EventRecord {
  const own = matches.filter((m) => m.status === "COMPLETED" && (m.team1Id === teamId || m.team2Id === teamId));
  const wins = own.filter((m) => m.winnerId === teamId).length;
  const draws = own.filter((m) => m.winnerId === null).length;
  return { wins, draws, losses: own.length - wins - draws };
}
