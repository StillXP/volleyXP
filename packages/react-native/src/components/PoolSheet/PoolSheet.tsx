import { DataTable, Icon, theme, useColors, useSizeClass } from '@squilp/react-native';
import { poolSheetRows, poolSheetWords, type PoolSheetCell, type PoolSheetRow, type PoolSheetProps as SharedPoolSheetProps } from '@volleyxp/core';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text as NativeText, View, type ViewStyle } from 'react-native';
import { Destination } from '../destination.js';

export type PoolSheetProps = SharedPoolSheetProps;

// One result: an icon and the score, with the sentence a screen reader says in
// their place, such as "Dig Deep lost to Sandstorm, 15 to 21".
function Result({ cell, onMatchPress }: { cell: PoolSheetCell; onMatchPress?: (matchId: string) => void }) {
  const colors = useColors();
  const box: ViewStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.space.inline.xs,
    minHeight: theme.size.control.md,
    padding: theme.space.inset.sm,
    borderWidth: theme.border.width.thin,
    borderRadius: theme.radius.control,
    borderColor: cell.outcome === 'won' ? colors.borderSuccess : cell.outcome === 'lost' ? colors.borderDanger : cell.outcome === 'self' ? 'transparent' : colors.borderDefault,
    backgroundColor: cell.outcome === 'won' ? colors.backgroundSuccessSubtle : cell.outcome === 'lost' ? colors.backgroundDangerSubtle : cell.outcome === 'self' ? colors.backgroundSubtle : undefined,
  };
  if (cell.outcome === 'self') return <View style={box} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden />;
  const color = cell.outcome === 'live' ? colors.textLive : cell.outcome === 'upcoming' || cell.outcome === 'unscheduled' ? colors.textMuted : colors.textDefault;
  const content = (
    <>
      {cell.outcome === 'won' && <Icon name="confirm" size="sm" color="success" />}
      {cell.outcome === 'lost' && <Icon name="close" size="sm" color="danger" />}
      <NativeText style={[theme.text.body.sm, { color, fontVariant: ['tabular-nums'] }]}>{cell.text}</NativeText>
    </>
  );
  const { matchId } = cell;
  return onMatchPress && matchId ? (
    <Pressable role="button" aria-label={cell.label} onPress={() => onMatchPress(matchId)} style={({ pressed }) => [box, pressed && { borderColor: colors.borderStrong }]}>
      {content}
    </Pressable>
  ) : (
    <View accessible aria-label={cell.label} style={box}>
      {content}
    </View>
  );
}

// A pool sheet on Squilp's Data table (0146): a row for each team and a column
// for each opponent, so a team's whole record reads across its row. On phones
// Data table turns each team into a card of its matches. Once every match has
// a winner, each team's destination shows beside its name (0148).
export function PoolSheet({ teams, matches, caption, hideCaption, onMatchPress, onDestinationPress }: PoolSheetProps) {
  const colors = useColors();
  const compact = useSizeClass() === 'compact';
  const rows = poolSheetRows(teams, matches);
  const columns: { key: string; header: string; cell?: (row: PoolSheetRow) => ReactNode; value?: (row: PoolSheetRow) => string; rowHeader?: boolean }[] = [
    {
      key: 'name',
      header: poolSheetWords.team,
      rowHeader: true,
      // The destination tag sits beside the name, not in it: the name is one
      // element for screen readers, and would swallow the link (0148).
      cell: (row) => (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.space.inline.sm }}>
          <View
            accessible
            aria-label={row.seed === undefined ? row.name : `${row.name}, ${poolSheetWords.seed.toLowerCase()} ${row.seed}`}
            style={{ flexDirection: 'row', alignItems: 'baseline', gap: theme.space.inline.xs }}
          >
            {row.seed !== undefined && <NativeText style={[theme.text.caption, { color: colors.textMuted, fontVariant: ['tabular-nums'] }]}>{row.seed}</NativeText>}
            <NativeText style={[theme.text.body.md, { color: colors.textDefault }]}>{row.name}</NativeText>
          </View>
          {row.destination && <Destination team={row.name} teamId={row.teamId} destination={row.destination} onPress={onDestinationPress} />}
        </View>
      ),
    },
    ...teams.map((opponent, index) => ({
      key: `vs-${opponent.teamId}`,
      header: opponent.name,
      value: (row: PoolSheetRow) => row.cells[index]!.text,
      // A phone card has no line for the team against itself (0154).
      cell: (row: PoolSheetRow) => (compact && row.cells[index]!.outcome === 'self' ? null : <Result cell={row.cells[index]!} onMatchPress={onMatchPress} />),
    })),
  ];
  const table = <DataTable caption={caption} hideCaption={hideCaption} columns={columns} rows={rows} rowKey={(row) => row.teamId} manual />;
  if (compact) return table;
  // Data table shares its width evenly between columns, so a pool of up to 8
  // teams on a tablet keeps each column wide enough for a score with its icon,
  // plus the cell's padding, and scrolls sideways when it can't fit.
  const column = theme.size.control.lg * 2 + theme.space.inset.md;
  return (
    <ScrollView horizontal contentContainerStyle={{ flexGrow: 1 }}>
      <View style={{ flexGrow: 1, minWidth: column * (teams.length + 1) }}>{table}</View>
    </ScrollView>
  );
}
