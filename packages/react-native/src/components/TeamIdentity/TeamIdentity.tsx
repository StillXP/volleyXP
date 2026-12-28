import { Avatar, theme, useColors } from '@squilp/react-native';
import { crestWords, type TeamIdentityProps as SharedTeamIdentityProps, type TeamIdentitySize } from '@volleyxp/core';
import { Linking, Pressable, Text as NativeText, View, type ViewStyle } from 'react-native';

export type TeamIdentityProps = SharedTeamIdentityProps;

// The name grows with the crest; the detail stays small under it.
const nameStyle = { sm: theme.text.label.sm, md: theme.text.label.md, lg: theme.text.label.lg } satisfies Record<TeamIdentitySize, object>;
const detailStyle = { sm: theme.text.caption, md: theme.text.body.sm, lg: theme.text.body.sm } satisfies Record<TeamIdentitySize, object>;

// A team's crest and name (0125). The crest is decorative, because the name
// is written beside it. With href it is one link, with onPress one button.
export function TeamIdentity({ name, crest, detail, size = 'md', href, onPress }: TeamIdentityProps) {
  const colors = useColors();
  const look = (pressed: boolean): ViewStyle => ({
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    flexShrink: 1,
    gap: size === 'lg' ? theme.space.inline.md : theme.space.inline.sm,
    borderRadius: theme.radius.control,
    backgroundColor: pressed ? colors.backgroundSubtlePressed : undefined,
  });
  const body = (
    <>
      <Avatar name={crestWords(name)} src={crest} size={size} shape="square" decorative />
      <View style={{ flexShrink: 1 }}>
        <NativeText style={[nameStyle[size], { color: colors.textDefault }]} numberOfLines={1} ellipsizeMode="tail">
          {name}
        </NativeText>
        {detail && (
          <NativeText style={[detailStyle[size], { color: colors.textMuted }]} numberOfLines={1} ellipsizeMode="tail">
            {detail}
          </NativeText>
        )}
      </View>
    </>
  );
  if (href === undefined && !onPress) return <View style={look(false)}>{body}</View>;
  return (
    <Pressable
      role={href === undefined ? 'button' : 'link'}
      aria-label={detail ? `${name}, ${detail}` : name}
      onPress={() => {
        if (onPress) onPress();
        else if (href !== undefined) void Linking.openURL(href);
      }}
      hitSlop={theme.space.inline.xs}
      style={({ pressed }) => look(pressed)}
    >
      {body}
    </Pressable>
  );
}
