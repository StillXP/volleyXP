import { Card } from '@squilp/react';
import textStyles from '@squilp/tokens/text-styles.module.css';
import { describeStat, type StatTileProps as SharedStatTileProps } from '@volleyxp/core';
import styles from './StatTile.module.css';

export type StatTileProps = SharedStatTileProps;

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

// One figure with its label, on a Card (0126). The drawn text is hidden from
// screen readers, and a hidden sentence reads the label and figure together.
export function StatTile({ label, value, valueLabel, detail, change, href, onPress }: StatTileProps) {
  return (
    <Card href={href} onPress={onPress}>
      <span className={styles.hidden}>{describeStat({ label, value, valueLabel, detail, change })}</span>
      <span className={styles.tile} aria-hidden="true">
        <span className={cx(styles.label, textStyles['label-md'])}>{label}</span>
        <span className={cx(styles.value, textStyles['heading-xl'])}>{value}</span>
        {detail && <span className={cx(styles.muted, textStyles['body-sm'])}>{detail}</span>}
        {change && <span className={cx(styles[change.tone ?? 'neutral'], textStyles['label-sm'])}>{change.text}</span>}
      </span>
    </Card>
  );
}
