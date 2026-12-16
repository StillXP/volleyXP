import { Badge, Heading, List, Tabs, theme, useColors } from '@squilp/react-native';
import { scheduleGroups, scheduleWords, type ScheduleGrouping, type ScheduleListProps as SharedScheduleListProps } from '@volleyxp/core';
import { Text as NativeText, View } from 'react-native';

export type ScheduleListProps = SharedScheduleListProps;

// Matches grouped by day, court or round (0128): a heading and a List for
// each group, and Tabs to choose the grouping when there is more than one.
export function ScheduleList({ matches, groupings = ['day'], groupBy, defaultGroupBy, onGroupByChange, timeZone, headingLevel = 2, onMatchPress }: ScheduleListProps) {
  const colors = useColors();
  const groups = (by: ScheduleGrouping) => {
    const list = scheduleGroups(matches, by, { venueTimeZone: timeZone });
    if (list.length === 0) return <NativeText style={[theme.text.body.md, { color: colors.textMuted }]}>{scheduleWords.empty}</NativeText>;
    return (
      <View style={{ gap: theme.space.stack.lg }}>
        {list.map((group) => (
          <View key={group.key} style={{ gap: theme.space.stack.sm }}>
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
          </View>
        ))}
      </View>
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
