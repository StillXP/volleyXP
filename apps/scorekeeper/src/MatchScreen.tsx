import { formatMatchResult, formatSetScore } from '@squilp/core';
import { Alert, Badge, Button, Card, EmptyState, Heading, Spinner, Stack, Text, TopAppBar, useColors } from '@squilp/react-native';
import { useEffect, useRef, type ReactNode } from 'react';
import { AccessibilityInfo, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ConnectionStatus, points } from './ConnectionStatus';
import { useScorekeeper } from './ScorekeeperProvider';
import { canScore, countedPoints, scoreOf, type Side } from './scoring';
import { styles } from './styles';

// Scoring one match: a point button for each team, undo, the sets so far, and
// whether the server has every point (plan, Live and network states).
export function MatchScreen({ matchId, onBack }: { matchId: string; onBack: () => void }) {
  const { matches, eventsFor, waitingFor, queue, online, addPoint, undo } = useScorekeeper();
  const colors = useColors();
  const match = matches.list.find(({ id }) => id === matchId);
  const events = eventsFor(matchId);
  const score = match ? scoreOf(events, match.format) : undefined;
  const waiting = waitingFor(matchId);

  // Each point is announced politely, once (plan, Live and network states).
  const spoken = useRef<string | undefined>(undefined);
  const said = match && score ? `${match.home} ${score.current[0]}, ${match.away} ${score.current[1]}` : undefined;
  useEffect(() => {
    if (said && spoken.current !== undefined && spoken.current !== said) AccessibilityInfo.announceForAccessibility(said);
    spoken.current = said;
  }, [said]);

  const screen = (title: string, body: ReactNode) => (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.backgroundPage }]}>
      <TopAppBar title={title} onBack={onBack} headingLevel={1} />
      <ScrollView contentContainerStyle={styles.content}>{body}</ScrollView>
    </SafeAreaView>
  );

  if (!match || !score) {
    return screen(
      'Match',
      matches.state === 'loading' ? <Spinner label="Loading match" /> : <EmptyState title="Match not found" description="It may have been moved. Go back to today's matches." />,
    );
  }

  const team = (side: Side, name: string, points: number) => (
    <View style={{ flex: 1 }}>
      <Card>
        <Stack gap="sm" align="center">
          <Text variant="label-lg">{name}</Text>
          <View accessible accessibilityLabel={`${name}: ${points}`}>
            <Heading level={2} size="display">{String(points)}</Heading>
          </View>
          <Button size="lg" fullWidth disabled={!canScore(score)} onPress={() => addPoint(match.id, side)}>
            {`Point ${name}`}
          </Button>
        </Stack>
      </Card>
    </View>
  );

  const setNumber = score.sets.length + 1;
  const result = score.sets.length > 0 ? formatMatchResult(score.sets) : undefined;
  const winner = score.winner === 'home' ? match.home : score.winner === 'away' ? match.away : undefined;

  return screen(
    `${match.home} vs ${match.away}`,
    <Stack gap="lg">
      <ConnectionStatus />
      {winner && result && (
        <Alert tone="success" title={`${winner} won`} announce>
          {result.text}
        </Alert>
      )}
      <Stack direction="horizontal" gap="sm" align="center" justify="between">
        <Text variant="label-md" color="muted">{winner ? 'Final' : `Set ${setNumber} · ${match.court}`}</Text>
        {!winner && countedPoints(events).length > 0 && <Badge tone="live">Live</Badge>}
      </Stack>
      <Stack direction="horizontal" gap="md">
        {team('home', match.home, score.current[0])}
        {team('away', match.away, score.current[1])}
      </Stack>
      <Button variant="secondary" iconStart="back" disabled={countedPoints(events).length === 0} onPress={() => undo(match.id)}>
        Undo last point
      </Button>
      {score.sets.length > 0 && (
        <Stack gap="xs">
          <Heading level={2} size="xs">Sets</Heading>
          {score.sets.map((set, index) => {
            const formatted = formatSetScore(set);
            const won = set[0] > set[1] ? match.home : match.away;
            return (
              <View key={index} accessible accessibilityLabel={`Set ${index + 1}: ${won}, ${formatted.label}`}>
                <Text variant="body-md">{`Set ${index + 1}: ${won} ${formatted.text}`}</Text>
              </View>
            );
          })}
        </Stack>
      )}
      <SendStatus waiting={waiting} sending={queue.state === 'sending'} online={online} />
    </Stack>,
  );
}

// Whether the server has every point, in words.
function SendStatus({ waiting, sending, online }: { waiting: number; sending: boolean; online: boolean }) {
  if (sending) return <Spinner size="sm" label="Sending scores" />;
  if (waiting > 0) {
    return (
      <Text variant="body-sm" color="warning">
        {online ? `${points(waiting)} not sent yet` : `${points(waiting)} kept on this phone, not sent yet`}
      </Text>
    );
  }
  return <Text variant="body-sm" color="muted">All points sent</Text>;
}
