// A schedule of matches, grouped by day, court or round (decision record
// 0128). Built on Squilp's List, with Tabs to choose the grouping; times come
// from Squilp's formatting helpers, at the venue (0053).
import { formatDate, formatTime, type DateOptions } from '@squilp/core';
import { matchStatusText, type MatchStatus } from './match.js';

export const scheduleGroupings = ['day', 'court', 'round'] as const;
export type ScheduleGrouping = (typeof scheduleGroupings)[number];

/** One match in the schedule. */
export interface ScheduleMatch {
  matchId: string;
  /** The first team's name, or where it comes from. */
  team1: string;
  team2: string;
  /** When it starts: a Date, an ISO string or a time in milliseconds. */
  start: Date | string | number;
  /** The court, such as "Court 1". */
  court?: string;
  /** The round or pool, such as "Pool A" or "Quarterfinal". */
  round?: string;
  status: MatchStatus;
  /** The result once it is played, such as "2–0", shown in place of "Final". */
  result?: string;
  /** The match's page. */
  href?: string;
}

/** The props ScheduleList has on every platform. */
export interface ScheduleListProps {
  matches: ScheduleMatch[];
  /**
   * The groupings people can choose between, as tabs. With one, there are no tabs.
   * @default ['day']
   */
  groupings?: ScheduleGrouping[];
  /** The grouping shown, when the parent controls it. */
  groupBy?: ScheduleGrouping;
  /** The grouping shown first, when the list keeps its own. The first of groupings when left out. */
  defaultGroupBy?: ScheduleGrouping;
  /** Called with the grouping after people choose one. */
  onGroupByChange?: (groupBy: ScheduleGrouping) => void;
  /** The venue's time zone, such as "America/Chicago". Times and days are the venue's, named when the viewer's clock differs. */
  timeZone?: string;
  /**
   * The level of each group's heading.
   * @default 2
   */
  headingLevel?: 2 | 3 | 4 | 5 | 6;
  /** Called when a match is pressed, with its id. Without it, a match with href is a link. */
  onMatchPress?: (matchId: string) => void;
}

export const scheduleWords = {
  groupBy: 'Group matches by',
  day: 'Day',
  court: 'Court',
  round: 'Round',
  versus: 'vs',
  final: 'Final',
  noCourt: 'Court to be decided',
  noRound: 'Other matches',
  empty: 'No matches scheduled',
} as const;

/** A match ready to draw as a list row. */
export interface ScheduleRow {
  match: ScheduleMatch;
  title: string;
  /** The time and whichever of court and round the grouping does not already say. */
  description: string;
  /** What the badge says, when it has one: "Live", or the result or "Final". */
  badge?: { text: string; tone: 'live' | 'neutral' };
}

export interface ScheduleGroup {
  key: string;
  title: string;
  rows: ScheduleRow[];
}

const time = (start: ScheduleMatch['start']) => new Date(start).getTime();

// The day a match is on, at the venue, as a sortable key.
const dayKey = (start: ScheduleMatch['start'], timeZone: string | undefined) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(start));

/** Groups the matches, each group and its matches in time order; courts in their natural order, so Court 2 comes before Court 10. */
export function scheduleGroups(matches: readonly ScheduleMatch[], groupBy: ScheduleGrouping, options: DateOptions = {}): ScheduleGroup[] {
  const sorted = [...matches].sort((a, b) => time(a.start) - time(b.start));
  const groups = new Map<string, ScheduleGroup>();
  const zone = options.venueTimeZone ?? options.viewerTimeZone;
  for (const match of sorted) {
    const key = groupBy === 'day' ? dayKey(match.start, zone) : groupBy === 'court' ? (match.court ?? '') : (match.round ?? '');
    const title = groupBy === 'day' ? formatDate(match.start, options).text : key || (groupBy === 'court' ? scheduleWords.noCourt : scheduleWords.noRound);
    const group = groups.get(key) ?? { key, title, rows: [] };
    groups.set(key, group);
    const description = [formatTime(match.start, options).text, groupBy !== 'court' && match.court, groupBy !== 'round' && match.round].filter(Boolean).join(' · ');
    const badge =
      match.status === 'live' ? { text: matchStatusText.live, tone: 'live' as const } : match.status === 'completed' ? { text: match.result ?? scheduleWords.final, tone: 'neutral' as const } : undefined;
    group.rows.push({ match, title: `${match.team1} ${scheduleWords.versus} ${match.team2}`, description, ...(badge && { badge }) });
  }
  const list = [...groups.values()];
  if (groupBy === 'court') list.sort((a, b) => (a.key === '' ? 1 : b.key === '' ? -1 : a.key.localeCompare(b.key, undefined, { numeric: true })));
  return list;
}
