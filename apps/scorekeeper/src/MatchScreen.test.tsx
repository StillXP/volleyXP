import { describe, expect, jest, test } from '@jest/globals';
import { SquilpProvider, ToastProvider } from '@squilp/react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MatchScreen } from './MatchScreen';
import { ScorekeeperProvider } from './ScorekeeperProvider';
import type { Storage } from './queue';
import { MockServer } from './server';

// A fresh store for each test, so no points carry over.
const memory = (): Storage => {
  const items = new Map<string, string>();
  return { getItem: async (key) => items.get(key) ?? null, setItem: async (key, value) => void items.set(key, value) };
};

jest.setTimeout(20_000);

async function setup(server = new MockServer(undefined, 0)) {
  await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <SquilpProvider colorMode="light">
        <ToastProvider>
          <ScorekeeperProvider server={server} storage={memory()} retryEvery={50}>
            <MatchScreen matchId="m1" onBack={() => undefined} />
          </ScorekeeperProvider>
        </ToastProvider>
      </SquilpProvider>
    </SafeAreaProvider>,
  );
  return server;
}

describe('MatchScreen', () => {
  test('a point adds to the team’s score and is sent', async () => {
    const server = await setup();
    await screen.findByText('Point Dig Deep');
    await act(async () => fireEvent.press(screen.getByText('Point Dig Deep')));
    expect(screen.getByLabelText('Dig Deep: 1')).toBeTruthy();
    expect(await screen.findByText('All points sent')).toBeTruthy();
    expect(server.stored.size).toBe(1);
  });

  test('offline, points are kept and the scorer is told; back online, they are sent', async () => {
    const server = await setup();
    await screen.findByText('Point Net Gains VC');
    server.reachable = false;
    await act(async () => fireEvent.press(screen.getByText('Point Net Gains VC')));
    expect(await screen.findByText("You're offline")).toBeTruthy();
    expect(screen.getByText('1 point kept on this phone, not sent yet')).toBeTruthy();
    expect(server.stored.size).toBe(0);
    server.reachable = true;
    expect(await screen.findByText('All points sent')).toBeTruthy();
    expect(screen.queryByText("You're offline")).toBeNull();
    expect(server.stored.size).toBe(1);
  });

  test('a refused send is shown with Try again, which sends the points', async () => {
    const server = await setup();
    await screen.findByText('Point Dig Deep');
    server.failNext = true;
    await act(async () => fireEvent.press(screen.getByText('Point Dig Deep')));
    expect(await screen.findByText("Couldn't send scores")).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText('Try again')));
    expect(await screen.findByText('All points sent')).toBeTruthy();
    expect(screen.queryByText("Couldn't send scores")).toBeNull();
  });

  test('undo takes back the last point', async () => {
    await setup();
    await screen.findByText('Point Dig Deep');
    await act(async () => fireEvent.press(screen.getByText('Point Dig Deep')));
    await act(async () => fireEvent.press(screen.getByText('Undo last point')));
    expect(screen.getByLabelText('Dig Deep: 0')).toBeTruthy();
  });
});
