import { DataTable, Icon } from '@squilp/react';
import textStyles from '@squilp/tokens/text-styles.module.css';
import { poolSheetRows, poolSheetWords, type PoolSheetCell, type PoolSheetRow, type PoolSheetProps as SharedPoolSheetProps } from '@volleyxp/core';
import type { ReactNode } from 'react';
import { Destination } from '../destination.js';
import styles from './PoolSheet.module.css';

export type PoolSheetProps = SharedPoolSheetProps;

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

const icons: Partial<Record<PoolSheetCell['outcome'], ReactNode>> = {
  won: <Icon name="confirm" size="sm" color="success" />,
  lost: <Icon name="close" size="sm" color="danger" />,
};

// One result: what it shows, hidden from screen readers, and the sentence they
// say in its place, such as "Dig Deep lost to Sandstorm, 15 to 21".
function Result({ cell, onMatchPress }: { cell: PoolSheetCell; onMatchPress?: (matchId: string) => void }) {
  if (cell.outcome === 'self') return <span className={cx(styles.result, styles.own)} aria-hidden="true" />;
  const className = cx(styles.result, styles[cell.outcome], textStyles['body-sm']);
  const content = (
    <>
      <span className={styles.shown} aria-hidden="true">
        {icons[cell.outcome]}
        {cell.text}
      </span>
      <span className={styles.hidden}>{cell.label}</span>
    </>
  );
  const { matchId } = cell;
  return onMatchPress && matchId ? (
    <button type="button" className={cx(className, styles.pressable)} onClick={() => onMatchPress(matchId)}>
      {content}
    </button>
  ) : (
    <span className={className}>{content}</span>
  );
}

// A pool sheet on Squilp's Data table (0146): a row for each team and a column
// for each opponent, so a team's whole record reads across its row. On narrow
// screens Data table turns each team into a card of its matches. Once every
// match has a winner, each team's destination shows beside its name (0148).
export function PoolSheet({ teams, matches, caption, hideCaption, onMatchPress, onDestinationPress }: PoolSheetProps) {
  const rows = poolSheetRows(teams, matches);
  const columns: { key: string; header: string; cell?: (row: PoolSheetRow) => ReactNode; value?: (row: PoolSheetRow) => string; rowHeader?: boolean }[] = [
    {
      key: 'name',
      header: poolSheetWords.team,
      rowHeader: true,
      cell: (row) => (
        <span className={styles.team}>
          <span className={styles.name}>
            {row.seed !== undefined && (
              <span className={cx(styles.seed, textStyles.caption)}>
                <span className={styles.hidden}>{poolSheetWords.seed} </span>
                {row.seed}
              </span>
            )}
            <span>{row.name}</span>
          </span>
          {row.destination && <Destination team={row.name} teamId={row.teamId} destination={row.destination} onPress={onDestinationPress} />}
        </span>
      ),
    },
    ...teams.map((opponent, index) => ({
      key: `vs-${opponent.teamId}`,
      header: opponent.name,
      value: (row: PoolSheetRow) => row.cells[index]!.text,
      cell: (row: PoolSheetRow) => <Result cell={row.cells[index]!} onMatchPress={onMatchPress} />,
    })),
  ];
  return (
    <div className={cx(styles.sheet, hideCaption && styles.quiet)}>
      <DataTable caption={caption} hideCaption={hideCaption} columns={columns} rows={rows} rowKey={(row) => row.teamId} manual />
    </div>
  );
}
