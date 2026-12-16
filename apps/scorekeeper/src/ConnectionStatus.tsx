import { Alert, Button } from '@squilp/react-native';
import { useScorekeeper } from './ScorekeeperProvider';

// The offline and couldn't-save states (plan, Live and network states): one
// banner at the top of each screen. Each is announced once when it appears.
export function ConnectionStatus() {
  const { online, queue, waitingFor, retry } = useScorekeeper();
  const waiting = waitingFor();

  if (queue.state === 'failed' && queue.failure === 'rejected') {
    return (
      <Alert
        tone="danger"
        title="Couldn't send scores"
        announce
        action={<Button size="sm" variant="secondary" onPress={retry}>Try again</Button>}
      >
        {`The server didn't take ${points(waiting)}. They're kept on this phone.`}
      </Alert>
    );
  }
  if (!online) {
    return (
      <Alert tone="warning" title="You're offline" announce>
        Scores you enter are kept on this phone and sync when you're back online.
      </Alert>
    );
  }
  return null;
}

export const points = (count: number) => (count === 1 ? '1 point' : `${count} points`);
