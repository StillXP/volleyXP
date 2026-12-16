import { formatTime } from '@squilp/core';
import { Badge, Button, Card, EmptyState, Heading, List, Skeleton, Stack, Switch, Text, TopAppBar, useColors } from '@squilp/react-native';
import { ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ConnectionStatus, points } from './ConnectionStatus';
import { useScorekeeper } from './ScorekeeperProvider';
import { scoreOf } from './scoring';
import { styles } from './styles';

// Today's matches for this scorer, each with how its score stands and whether
// the server has it.
export function MatchesScreen({ onOpen }: { onOpen: (matchId: string) => void }) {
  const { matches, reload, eventsFor, waitingFor, serverReachable, setServerReachable, refuseNextSend } = useScorekeeper();
  const colors = useColors();

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.backgroundPage }]}>
      <TopAppBar title="Matches" headingLevel={1} />
      <ScrollView contentContainerStyle={styles.content}>
        <Stack gap="lg">
          <ConnectionStatus />
          {matches.state === 'loading' && <Skeleton shape="text" lines={3} />}
          {matches.state === 'failed' && (
            <EmptyState
              title="Couldn't load matches"
              description="Check your connection and try again."
              icon="error"
              action={<Button onPress={reload}>Try again</Button>}
            />
          )}
          {matches.state === 'ready' && matches.list.length === 0 && (
            <EmptyState title="No matches today" description="Matches you're scoring appear here." />
          )}
          {matches.state === 'ready' && matches.list.length > 0 && (
            <Stack gap="sm">
              {matches.stale && matches.loadedAt !== undefined && (
                <Stack direction="horizontal" gap="sm" align="center" justify="between">
                  <Text variant="body-sm" color="muted">{`Updated ${formatTime(matches.loadedAt).text}`}</Text>
                  <Button size="sm" variant="tertiary" onPress={reload}>Refresh</Button>
                </Stack>
              )}
              <List
                label="Today's matches"
                items={matches.list.map((match) => {
                  const score = scoreOf(eventsFor(match.id), match.format);
                  const waiting = waitingFor(match.id);
                  const started = score.sets.length > 0 || score.current[0] + score.current[1] > 0;
                  const details = [formatTime(match.startsAt).text, match.court, waiting > 0 ? `${points(waiting)} not sent yet` : undefined];
                  return {
                    key: match.id,
                    title: `${match.home} vs ${match.away}`,
                    description: details.filter(Boolean).join(' · '),
                    trailing: score.winner ? (
                      <Badge>Final</Badge>
                    ) : started ? (
                      <Badge tone="live">Live</Badge>
                    ) : undefined,
                    onPress: () => onOpen(match.id),
                  };
                })}
              />
            </Stack>
          )}
          <Card>
            <Stack gap="md">
              <Heading level={2} size="xs">Test the connection</Heading>
              <Text variant="body-sm" color="muted">
                The server is a stand-in on this phone, so the offline and couldn't-send states can be tried anywhere.
              </Text>
              <Switch label="Server reachable" checked={serverReachable} onCheckedChange={setServerReachable} />
              <Button variant="secondary" size="sm" onPress={refuseNextSend}>Refuse the next send</Button>
            </Stack>
          </Card>
        </Stack>
      </ScrollView>
    </SafeAreaView>
  );
}
