import { Card, theme, useColors, type ColorRole } from '@squilp/react-native';
import { describeStat, type StatChangeTone, type StatTileProps as SharedStatTileProps } from '@volleyxp/core';
import { Text as NativeText, View } from 'react-native';

export type StatTileProps = SharedStatTileProps;

const toneColor = { positive: 'textSuccess', negative: 'textDanger', neutral: 'textMuted' } as const satisfies Record<StatChangeTone, ColorRole>;

// One figure with its label, on a Card (0126). One label reads the label and
// figure together: the tile's own, or, when it is pressable, the card's,
// which takes its name from it.
export function StatTile({ label, value, valueLabel, detail, change, href, onPress }: StatTileProps) {
  const colors = useColors();
  const pressable = href !== undefined || onPress !== undefined;
  return (
    <Card href={href} onPress={onPress}>
      <View accessible={!pressable} aria-label={describeStat({ label, value, valueLabel, detail, change })} style={{ gap: theme.space.stack.xs }}>
        <NativeText style={[theme.text.label.md, { color: colors.textMuted }]}>{label}</NativeText>
        <NativeText style={[theme.text.heading.xl, { color: colors.textDefault, fontVariant: ['tabular-nums'] }]}>{value}</NativeText>
        {detail && <NativeText style={[theme.text.body.sm, { color: colors.textMuted }]}>{detail}</NativeText>}
        {change && <NativeText style={[theme.text.label.sm, { color: colors[toneColor[change.tone ?? 'neutral']] }]}>{change.text}</NativeText>}
      </View>
    </Card>
  );
}
