import { icons, iconViewBox } from '@squilp/core';
import { Button, Heading, Icon, Text, theme, useColors, type ColorRole } from '@squilp/react-native';
import { matchPaths, matchStatusText, matchWords, videoText, type MatchViewProps as SharedMatchViewProps, type MatchStatus, type PathTone } from '@volleyxp/core';
import type { ReactNode } from 'react';
import { Linking, Modal, ScrollView, Share, Text as NativeText, View } from 'react-native';
import { Path, Svg } from 'react-native-svg';
import { MatchCard } from '../MatchCard/MatchCard.js';

export interface MatchViewProps extends SharedMatchViewProps {
  /** Content under the score, such as an organizer's scoring controls. Leave it out for a read-only view. */
  children?: ReactNode;
}

const statusColor = { upcoming: 'textInfo', live: 'textLive', completed: 'textSuccess' } as const satisfies Record<MatchStatus, ColorRole>;

const tones = {
  win: { background: 'backgroundSuccessSubtle', border: 'borderSuccess', bubble: 'backgroundSuccess', icon: 'textOnSuccess', label: 'textSuccess' },
  loss: { background: 'backgroundDangerSubtle', border: 'borderDanger', bubble: 'backgroundDanger', icon: 'textOnDanger', label: 'textDanger' },
  neutral: { background: 'backgroundSubtle', border: 'borderDefault', bubble: 'backgroundSubtlePressed', icon: 'textDefault', label: 'textMuted' },
} as const satisfies Record<PathTone, Record<string, ColorRole>>;

function PathCard({ label, destination, tone, icon, onView }: { label: string; destination: string; tone: PathTone; icon: 'confirm' | 'close'; onView: (() => void) | undefined }) {
  const colors = useColors();
  const roles = tones[tone];
  return (
    <View
      role="group"
      aria-label={`${label} ${destination}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.space.inline.md,
        paddingVertical: theme.space.inset.sm,
        paddingHorizontal: theme.space.inline.md,
        borderWidth: theme.border.width.thin,
        borderColor: colors[roles.border],
        borderRadius: theme.radius.control,
        backgroundColor: colors[roles.background],
      }}
    >
      <View style={{ padding: theme.space.inset.sm, borderRadius: theme.radius.pill, backgroundColor: colors[roles.bubble] }}>
        {/* Drawn from the icon map in the bubble's on-color, which Icon's text roles do not include. */}
        <Svg width={theme.size.icon.md} height={theme.size.icon.md} viewBox={iconViewBox} fill={colors[roles.icon]} aria-hidden>
          <Path d={icons[icon].path} />
        </Svg>
      </View>
      <View style={{ flex: 1 }}>
        <NativeText style={[theme.text.overline, { color: colors[roles.label], textTransform: 'uppercase' }]}>{label}</NativeText>
        <NativeText style={[theme.text.label.md, { color: colors.textDefault }]}>{destination}</NativeText>
      </View>
      {onView ? (
        <Button variant="tertiary" size="sm" iconEnd="next" onPress={onView}>
          {matchWords.view}
        </Button>
      ) : null}
    </View>
  );
}

// A match's details, as VolleyXP shows them (0088): its section, name and
// status, the score, when and where, where the winner and loser go, and video,
// share and close. A sheet: iOS presents it as a page sheet, Android full
// screen, and the back button or the escape gesture closes it. Squilp's Sheet,
// in wave 3, will take over its frame.
export function MatchView({ match, open, onClose, onNavigate, shareUrl, children }: MatchViewProps) {
  const colors = useColors();
  const paths = matchPaths(match);
  const go = (id: string | undefined) => (id && onNavigate ? () => onNavigate(id) : undefined);
  const divider = { borderColor: colors.borderDefault, borderTopWidth: theme.border.width.thin };
  const inset = { paddingHorizontal: theme.space.inset.lg };
  return (
    <Modal visible={open} onRequestClose={onClose} animationType="slide" presentationStyle="pageSheet">
      <View role="dialog" aria-label={match.title} aria-modal onAccessibilityEscape={onClose} style={{ flex: 1, backgroundColor: colors.backgroundModal }}>
        <ScrollView contentContainerStyle={{ paddingBottom: theme.space.inset.lg }}>
          <View style={{ ...inset, paddingVertical: theme.space.inset.md, flexDirection: 'row', alignItems: 'flex-end', gap: theme.space.inline.sm }}>
            <View style={{ flex: 1, gap: theme.space.stack.xs }}>
              <NativeText style={[theme.text.overline, { color: colors.textAccent, textTransform: 'uppercase' }]}>{match.section}</NativeText>
              <Heading level={2} size="md">
                {match.title}
              </Heading>
            </View>
            <NativeText style={[theme.text.overline, { color: colors[statusColor[match.status]], textTransform: 'uppercase' }]}>{matchStatusText[match.status]}</NativeText>
          </View>
          <View style={{ ...divider, ...inset, paddingTop: theme.space.inset.md, paddingBottom: theme.space.inset.sm }}>
            <MatchCard status={match.status} team1={match.team1} team2={match.team2} scoreOnly />
          </View>
          {children}
          {match.startTime || match.location ? (
            <View style={{ ...inset, gap: theme.space.stack.xs }}>
              {match.startTime ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space.inline.xs }}>
                  <Icon name="date" size="sm" color="muted" />
                  <Text variant="body-sm" color="muted">
                    {match.startTime}
                  </Text>
                </View>
              ) : null}
              {match.location ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space.inline.xs }}>
                  <Icon name="location" size="sm" color="muted" />
                  <Text variant="body-sm" color="muted">
                    {match.location}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
          <View style={{ ...inset, gap: theme.space.stack.sm, paddingTop: theme.space.inset.sm, paddingBottom: theme.space.inset.md }}>
            <NativeText role="heading" style={[theme.text.overline, { color: colors.textMuted, textTransform: 'uppercase' }]}>
              {matchWords.bracketPaths}
            </NativeText>
            <PathCard label={paths.winner.label} destination={paths.winner.path.destination} tone={paths.winner.tone} icon="confirm" onView={go(paths.winner.path.matchId)} />
            <PathCard label={paths.loser.label} destination={paths.loser.path.destination} tone={paths.loser.tone} icon="close" onView={go(paths.loser.path.matchId)} />
          </View>
          <View style={{ ...divider, ...inset, paddingTop: theme.space.inset.md, gap: theme.space.stack.sm }}>
            <Button variant={match.videoUrl ? 'primary' : 'secondary'} disabled={!match.videoUrl} fullWidth onPress={() => match.videoUrl && void Linking.openURL(match.videoUrl)}>
              {videoText(match.status, match.videoUrl)}
            </Button>
            {shareUrl ? (
              <Button variant="secondary" fullWidth onPress={() => void Share.share({ message: shareUrl, url: shareUrl, title: `${match.section} - ${match.title}` })}>
                {matchWords.share}
              </Button>
            ) : null}
            <Button variant="secondary" fullWidth onPress={onClose}>
              {matchWords.close}
            </Button>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
