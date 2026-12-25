import { theme, useColors, type ColorRole } from '@squilp/react-native';
import { matchStatusText, type MatchCardProps as SharedMatchCardProps, type MatchSide, type MatchStatus } from '@volleyxp/core';
import { useState } from 'react';
import { Text as NativeText, View } from 'react-native';

export type MatchCardProps = SharedMatchCardProps;

const statusColor = { upcoming: 'textInfo', live: 'textLive', completed: 'textSuccess' } as const satisfies Record<MatchStatus, ColorRole>;

// A highlighted team's row: green where it won, red where it lost, gray before the result.
const highlight = (team: MatchSide, status: MatchStatus, highlightedTeamId: string | undefined): ColorRole | undefined =>
  team.teamId !== undefined && team.teamId === highlightedTeamId
    ? status === 'completed'
      ? team.winner
        ? 'backgroundSuccessSubtle'
        : 'backgroundDangerSubtle'
      : 'backgroundSubtle'
    : undefined;

function TeamRow({ team, opponent, status, first, highlightedTeamId }: { team: MatchSide; opponent: MatchSide; status: MatchStatus; first: boolean; highlightedTeamId: string | undefined }) {
  const colors = useColors();
  const played = status !== 'upcoming';
  const background = highlight(team, status, highlightedTeamId);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.space.inline.sm,
        minHeight: theme.size.control.md,
        paddingLeft: theme.space.inset.md,
        paddingRight: theme.space.inset.sm,
        borderTopWidth: first ? 0 : theme.border.width.thin,
        borderTopColor: colors.borderDefault,
        backgroundColor: background ? colors[background] : 'transparent',
      }}
    >
      {team.seed !== undefined && <NativeText style={[theme.text.caption, { color: colors.textMuted }]}>{team.seed}</NativeText>}
      {/* The winner is in bold and has a filled set count, never color alone. */}
      <NativeText
        style={[
          team.winner ? theme.text.strong.md : theme.text.body.md,
          { flex: 1, color: team.placeholder ? colors.textMuted : colors.textDefault },
          team.placeholder && { fontStyle: 'italic' },
        ]}
        numberOfLines={1}
        ellipsizeMode="tail"
      >
        {team.name}
      </NativeText>
      {played &&
        team.setScores?.map((score, index) => (
          <NativeText
            key={index}
            style={[score > (opponent.setScores?.[index] ?? Infinity) ? theme.text.strong.sm : theme.text.caption, { minWidth: theme.size.icon.sm, textAlign: 'center', color: colors.textDefault }]}
          >
            {score}
          </NativeText>
        ))}
      {played && team.totalSets !== undefined && (
        <View style={{ minWidth: theme.size.icon.md, alignItems: 'center', justifyContent: 'center', backgroundColor: team.winner ? colors.backgroundSuccess : 'transparent' }}>
          <NativeText style={[team.winner ? theme.text.strong.md : theme.text.body.md, { color: team.winner ? colors.textOnSuccess : colors.textDefault }]}>{team.totalSets}</NativeText>
        </View>
      )}
    </View>
  );
}

// A match, drawn as VolleyXP draws it (0084, 0088): the short id on the card's
// edge, two team rows with seeds and set scores, and the status with the court
// and time under it, with an optional title above (0156). Bracket names it for screen readers and hides this drawing.
export function MatchCard({ title, shortId, status, team1, team2, location, startTime, highlightedTeamId, scoreOnly = false, centered = false }: MatchCardProps) {
  const colors = useColors();
  const meta = [status !== 'completed' && location, status === 'upcoming' && startTime].filter(Boolean).join('  ');
  const endRadius = theme.radius.control;
  // Centered: room above the teams as tall as the status line under them.
  const [footer, setFooter] = useState(0);
  const balance = centered && !scoreOnly;
  return (
    <View style={{ gap: theme.space.stack.xs, paddingVertical: scoreOnly ? 0 : theme.space.stack.sm, paddingLeft: shortId && !scoreOnly ? theme.space.inline.md : 0 }}>
      {balance && <View style={{ height: footer }} />}
      {title && !scoreOnly && !centered ? (
        <NativeText style={[theme.text.label.md, { color: colors.textDefault }]} numberOfLines={1} ellipsizeMode="tail">
          {title}
        </NativeText>
      ) : null}
      <View>
      <View
        style={{
          borderWidth: theme.border.width.thick,
          borderColor: colors.borderStrong,
          borderTopRightRadius: endRadius,
          borderBottomRightRadius: endRadius,
          borderTopLeftRadius: scoreOnly ? endRadius : 0,
          borderBottomLeftRadius: scoreOnly ? endRadius : 0,
          backgroundColor: colors.backgroundRaised,
          overflow: 'hidden',
        }}
      >
        <TeamRow team={team1} opponent={team2} status={status} first highlightedTeamId={highlightedTeamId} />
        <TeamRow team={team2} opponent={team1} status={status} first={false} highlightedTeamId={highlightedTeamId} />
      </View>
      {shortId && !scoreOnly && (
        <View
          style={{
            position: 'absolute',
            left: -theme.space.inline.md,
            top: '50%',
            transform: [{ translateY: '-50%' }],
            paddingHorizontal: theme.space.inline.xs,
            borderWidth: theme.border.width.thin,
            borderColor: colors.borderStrong,
            backgroundColor: colors.backgroundRaised,
          }}
        >
          <NativeText style={[theme.text.label.sm, { color: colors.textDefault }]}>{shortId}</NativeText>
        </View>
      )}
      </View>
      {!scoreOnly && (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: theme.space.inline.md }} onLayout={balance ? (event) => setFooter(event.nativeEvent.layout.height) : undefined}>
          <NativeText style={[theme.text.overline, { color: colors[statusColor[status]], textTransform: 'uppercase' }]}>{matchStatusText[status]}</NativeText>
          {meta ? <NativeText style={[theme.text.caption, { color: colors.textMuted }]}>{meta}</NativeText> : null}
        </View>
      )}
    </View>
  );
}
