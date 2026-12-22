import { Badge, DataTable, theme, useColors } from '@squilp/react-native';
import { standingsRows, standingsWords, type Formatted, type StandingsRow, type StandingsTableProps as SharedStandingsTableProps } from '@volleyxp/core';
import type { ReactNode } from 'react';
import { Text as NativeText, View } from 'react-native';
import { Destination } from '../destination.js';
import { TeamIdentity } from '../TeamIdentity/TeamIdentity.js';

export type StandingsTableProps = SharedStandingsTableProps;

// Shows what a helper wrote and says what it means: "T-3rd" is read "tied for 3rd".
function Said({ shown, end = false }: { shown: Formatted; end?: boolean }) {
  const colors = useColors();
  return (
    <NativeText aria-label={shown.label} style={[theme.text.body.md, { color: colors.textDefault, fontVariant: ['tabular-nums'], textAlign: end ? 'right' : 'left' }]}>
      {shown.text}
    </NativeText>
  );
}

// A pool's standings on Squilp's Data table (0127): sorted by rank to start,
// and by record, played or set ratio when people choose. Teams that reach the
// playoffs carry a badge, and a note under the table says how many do. Once a
// team's next stop is settled, its destination tag takes the badge's place (0148).
export function StandingsTable({ teams, caption, hideCaption, advancing, query, onTeamPress, onDestinationPress }: StandingsTableProps) {
  const colors = useColors();
  const rows = standingsRows(teams, advancing);
  const columns: { key: string; header: string; cell?: (row: StandingsRow) => ReactNode; value?: (row: StandingsRow) => number | string; sortable?: boolean; align?: 'start' | 'end'; rowHeader?: boolean }[] = [
    { key: 'rank', header: standingsWords.rank, cell: (row) => <Said shown={row.shown.rank} />, sortable: true },
    {
      key: 'name',
      header: standingsWords.team,
      rowHeader: true,
      cell: (row) => (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.space.inline.sm }}>
          <TeamIdentity name={row.name} crest={row.crest} size="sm" href={onTeamPress ? undefined : row.href} onPress={onTeamPress && (() => onTeamPress(row.teamId))} />
          {row.destination ? (
            <Destination team={row.name} teamId={row.teamId} destination={row.destination} onPress={onDestinationPress} />
          ) : (
            row.advances && (
              <Badge tone="success" size="sm">
                {standingsWords.playoffs}
              </Badge>
            )
          )}
        </View>
      ),
    },
    { key: 'played', header: standingsWords.played, align: 'end', sortable: true },
    { key: 'record', header: standingsWords.record, value: (row) => row.wins, cell: (row) => <Said shown={row.shown.record} end />, align: 'end', sortable: true },
    { key: 'ratio', header: standingsWords.setRatio, cell: (row) => <Said shown={row.shown.setRatio} end />, align: 'end', sortable: true },
  ];
  return (
    <View style={{ gap: theme.space.stack.sm }}>
      <DataTable caption={caption} hideCaption={hideCaption} columns={columns} rows={rows} rowKey={(row) => row.teamId} defaultSort={{ key: 'rank', direction: 'ascending' }} query={query} />
      {advancing ? <NativeText style={[theme.text.body.sm, { color: colors.textMuted }]}>{standingsWords.advancing(advancing)}</NativeText> : null}
    </View>
  );
}
