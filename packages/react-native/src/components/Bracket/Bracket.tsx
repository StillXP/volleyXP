import { IconButton, Stack, Text, theme, useColors } from '@squilp/react-native';
import { sizeClassFor } from '@squilp/core';
import { bracketView, matchWords, type BracketMatch, type BracketProps as SharedBracketProps, type BracketRound } from '@volleyxp/core';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text as NativeText, View, type ViewStyle } from 'react-native';
import { MatchCard } from '../MatchCard/MatchCard.js';
import { MatchView } from '../MatchView/MatchView.js';

export interface BracketProps extends SharedBracketProps {
  /** Content for an open match's details, such as scoring controls, by match id. */
  renderMatchActions?: (matchId: string) => ReactNode;
}

// One match: a button named by its summary, which opens its details in
// MatchView (0084, 0088). The drawing is hidden from screen readers.
function MatchItem({ match, onOpen, fixed }: { match: BracketMatch; onOpen: () => void; fixed: boolean }) {
  const colors = useColors();
  return (
    <Pressable
      role="button"
      aria-label={match.description}
      accessibilityHint={matchWords.details}
      onPress={onOpen}
      style={({ pressed }) => ({ ...(fixed ? { width: theme.size.card.sm } : { flex: 1 }), borderRadius: theme.radius.control, backgroundColor: pressed ? colors.backgroundSubtlePressed : 'transparent' })}
    >
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <MatchCard
          shortId={match.shortId}
          status={match.status}
          team1={match.team1}
          team2={match.team2}
          {...(match.location && { location: match.location })}
          {...(match.startTime && { startTime: match.startTime })}
          centered
        />
      </View>
    </Pressable>
  );
}

// The dashed lines between rounds, drawn as borders on absolutely placed views.
// They meet each card at the middle of its teams, MatchCard's centered layout,
// and the line in runs past the short id's inset to the card's edge.
function Connectors({ round, even, fed }: { round: BracketRound; even: boolean; fed: boolean }) {
  const colors = useColors();
  const join = theme.space.inset.lg;
  const line = { borderColor: colors.borderStrong, borderStyle: 'dashed' } as const;
  const width = theme.border.width.thin;
  const out: ViewStyle | undefined =
    round.joins === 'pairs'
      ? { position: 'absolute', left: '100%', width: join, borderRightWidth: width, ...(even ? { top: '50%', bottom: 0, borderTopWidth: width } : { top: 0, bottom: '50%', borderBottomWidth: width }) }
      : round.joins === 'straight'
        ? { position: 'absolute', left: '100%', width: join, top: '50%', borderTopWidth: width }
        : undefined;
  return (
    <>
      {fed && <View pointerEvents="none" style={{ position: 'absolute', left: -join, width: join + theme.space.inline.md, top: '50%', borderTopWidth: width, ...line }} />}
      {out && <View pointerEvents="none" style={{ ...out, ...line }} />}
    </>
  );
}

// A tournament bracket, single or double elimination, drawn as VolleyXP draws
// it (0084, 0088). Below the medium size class of its own width it shows one
// round at a time, with buttons to move between rounds; wider, it draws every
// round in columns joined by dashed lines, scrolling sideways, with the grand
// final at the end of the winners' row. Each match opens its details in MatchView.
export function Bracket({ teams, matches, format = 'single', label = matchWords.bracket, roundNote, renderMatchActions }: BracketProps) {
  const view = useMemo(() => bracketView(teams, matches, format), [teams, matches, format]);
  const colors = useColors();
  const [width, setWidth] = useState<number>();
  const [shown, setShown] = useState(0);
  const [open, setOpen] = useState<string>();
  const compact = width === undefined || sizeClassFor(width) === 'compact';

  // View moves the open details to that match, and the pager to its round.
  const goTo = (id: string) => {
    setOpen(id);
    const index = view.rounds.findIndex((round) => round.key === view.matches[id]?.roundKey);
    if (index >= 0) setShown(index);
  };

  const item = (id: string): ReactNode => (view.matches[id] ? <MatchItem match={view.matches[id]} onOpen={() => setOpen(id)} fixed={!compact} /> : null);

  const noteFor = (slots: readonly (string | null)[]) => {
    const id = slots.find((slot): slot is string => slot !== null);
    return id === undefined ? undefined : roundNote?.(id);
  };

  const roundName = (name: string, note: string | undefined) => (
    <View style={{ paddingBottom: theme.space.stack.xs, borderBottomWidth: theme.border.width.thin, borderBottomColor: colors.borderDefault }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <NativeText style={[theme.text.label.md, { color: colors.textMuted, textTransform: 'uppercase' }]}>{name}</NativeText>
      {note ? <NativeText style={[theme.text.body.sm, { color: colors.textMuted }]}>{note}</NativeText> : null}
    </View>
  );

  const shownRound = view.rounds[shown] ?? view.rounds[0];
  return (
    <View aria-label={label} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {compact && shownRound ? (
        <Stack gap="sm">
          <Stack direction="horizontal" justify="between" align="center">
            <IconButton icon="previous" label={matchWords.previousRound} disabled={shown <= 0} onPress={() => setShown(shown - 1)} />
            <View aria-live="polite">
              <Text variant="label-lg">{shownRound.name}</Text>
              {noteFor(shownRound.slots) ? (
                <Text variant="body-sm" color="muted">
                  {noteFor(shownRound.slots)}
                </Text>
              ) : null}
            </View>
            <IconButton icon="next" label={matchWords.nextRound} disabled={shown >= view.rounds.length - 1} onPress={() => setShown(shown + 1)} />
          </Stack>
          <View role="list">
            {shownRound.slots.map((id, index) =>
              id ? (
                <View key={id} role="listitem" style={{ paddingVertical: theme.space.stack.sm }}>
                  {item(id)}
                </View>
              ) : (
                <View key={`bye-${index}`} />
              ),
            )}
          </View>
        </Stack>
      ) : (
        <ScrollView horizontal>
          <View style={{ gap: theme.space.stack.xl, padding: theme.space.inset.sm }}>
            {view.sections.map(({ section, rounds }) => (
              <View key={section}>
                <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 2 * theme.space.inset.lg }}>
                  {rounds.map((round, roundIndex) => (
                    <View key={round.key} style={{ gap: theme.space.stack.sm }}>
                      {roundName(round.name, noteFor(round.slots))}
                      <View style={{ flex: 1 }}>
                        {round.slots.map((id, index) => (
                          <View key={id ?? `bye-${index}`} style={{ flex: 1, justifyContent: 'center', paddingVertical: theme.space.stack.sm }}>
                            {id ? (
                              <>
                                {item(id)}
                                <Connectors round={round} even={index % 2 === 0} fed={roundIndex > 0} />
                              </>
                            ) : (
                              // An invisible card keeps a bye's slot as tall as a match.
                              <View style={{ opacity: 0, width: theme.size.card.sm }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                                <MatchCard status="upcoming" team1={{ name: matchWords.tbd, placeholder: true, winner: false }} team2={{ name: matchWords.tbd, placeholder: true, winner: false }} centered />
                              </View>
                            )}
                          </View>
                        ))}
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
      )}
      {open && view.matches[open] ? (
        <MatchView match={view.matches[open]} open onClose={() => setOpen(undefined)} onNavigate={goTo}>
          {renderMatchActions?.(open)}
        </MatchView>
      ) : null}
    </View>
  );
}
