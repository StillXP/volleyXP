import { Badge, DataTable } from '@squilp/react';
import textStyles from '@squilp/tokens/text-styles.module.css';
import { standingsRows, standingsWords, type Formatted, type StandingsRow, type StandingsTableProps as SharedStandingsTableProps } from '@volleyxp/core';
import type { ReactNode } from 'react';
import { TeamIdentity } from '../TeamIdentity/TeamIdentity.js';
import styles from './StandingsTable.module.css';

export type StandingsTableProps = SharedStandingsTableProps;

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

// Shows what a helper wrote and says what it means: "T-3rd" is read "tied for 3rd".
const said = ({ text, label }: Formatted) =>
  text === label ? (
    text
  ) : (
    <>
      <span aria-hidden="true">{text}</span>
      <span className={styles.hidden}>{label}</span>
    </>
  );

// A pool's standings on Squilp's Data table (0127): sorted by rank to start,
// and by record, played or set ratio when people choose. Teams that reach the
// playoffs carry a badge, and a note under the table says how many do.
export function StandingsTable({ teams, caption, hideCaption, advancing, query, onTeamPress }: StandingsTableProps) {
  const rows = standingsRows(teams, advancing);
  const columns: { key: string; header: string; cell?: (row: StandingsRow) => ReactNode; value?: (row: StandingsRow) => number | string; sortable?: boolean; align?: 'start' | 'end'; rowHeader?: boolean }[] = [
    { key: 'rank', header: standingsWords.rank, cell: (row) => said(row.shown.rank), sortable: true },
    {
      key: 'name',
      header: standingsWords.team,
      rowHeader: true,
      cell: (row) => (
        <span className={styles.team}>
          <TeamIdentity name={row.name} crest={row.crest} size="sm" href={onTeamPress ? undefined : row.href} onPress={onTeamPress && (() => onTeamPress(row.teamId))} />
          {row.advances && (
            <Badge tone="success" size="sm">
              {standingsWords.playoffs}
            </Badge>
          )}
        </span>
      ),
    },
    { key: 'played', header: standingsWords.played, align: 'end', sortable: true },
    { key: 'record', header: standingsWords.record, value: (row) => row.wins, cell: (row) => said(row.shown.record), align: 'end', sortable: true },
    { key: 'ratio', header: standingsWords.setRatio, cell: (row) => said(row.shown.setRatio), align: 'end', sortable: true },
  ];
  return (
    <div className={styles.standings}>
      <DataTable caption={caption} hideCaption={hideCaption} columns={columns} rows={rows} rowKey={(row) => row.teamId} defaultSort={{ key: 'rank', direction: 'ascending' }} query={query} />
      {advancing ? <p className={cx(styles.note, textStyles['body-sm'])}>{standingsWords.advancing(advancing)}</p> : null}
    </div>
  );
}
