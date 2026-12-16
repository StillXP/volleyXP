import { Badge, Heading, List, Tabs } from '@squilp/react';
import textStyles from '@squilp/tokens/text-styles.module.css';
import { scheduleGroups, scheduleWords, type ScheduleGrouping, type ScheduleListProps as SharedScheduleListProps } from '@volleyxp/core';
import styles from './ScheduleList.module.css';

export type ScheduleListProps = SharedScheduleListProps;

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

// Matches grouped by day, court or round (0128): a heading and a List for
// each group, and Tabs to choose the grouping when there is more than one.
export function ScheduleList({ matches, groupings = ['day'], groupBy, defaultGroupBy, onGroupByChange, timeZone, headingLevel = 2, onMatchPress }: ScheduleListProps) {
  const groups = (by: ScheduleGrouping) => {
    const list = scheduleGroups(matches, by, { venueTimeZone: timeZone });
    if (list.length === 0) return <p className={cx(styles.empty, textStyles['body-md'])}>{scheduleWords.empty}</p>;
    return (
      <div className={styles.groups}>
        {list.map((group) => (
          <section key={group.key} className={styles.group}>
            <Heading level={headingLevel} size="xs">
              {group.title}
            </Heading>
            <List
              label={group.title}
              items={group.rows.map(({ match, title, description, badge }) => ({
                key: match.matchId,
                title,
                description,
                trailing: badge && (
                  <Badge tone={badge.tone} size="sm">
                    {badge.text}
                  </Badge>
                ),
                href: onMatchPress ? undefined : match.href,
                onPress: onMatchPress && (() => onMatchPress(match.matchId)),
              }))}
            />
          </section>
        ))}
      </div>
    );
  };
  if (groupings.length < 2) return groups(groupBy ?? groupings[0] ?? 'day');
  return (
    <Tabs
      label={scheduleWords.groupBy}
      value={groupBy}
      defaultValue={defaultGroupBy ?? groupings[0]}
      onValueChange={(value) => onGroupByChange?.(value as ScheduleGrouping)}
      items={groupings.map((by) => ({ value: by, label: scheduleWords[by], content: groups(by) }))}
    />
  );
}
