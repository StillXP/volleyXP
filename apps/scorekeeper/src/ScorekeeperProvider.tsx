import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { useToast } from '@squilp/react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Queue, type QueueState, type Storage } from './queue';
import { countedPoints, type ScoreEvent, type Side } from './scoring';
import { MockServer, type Match } from './server';

// The app's state: matches, the queue of points and the connection (0132).
// Online means the device has a connection and the server answers; the mock
// server's switches let either be turned off by hand.

export interface Matches {
  state: 'loading' | 'ready' | 'failed';
  list: Match[];
  /** When the list was last loaded from the server. Older than this session means it is stale. */
  loadedAt?: number;
  /** True when the list came from the device because the server could not be reached. */
  stale: boolean;
}

interface Scorekeeper {
  /** The mock server's switches, for trying the offline and couldn't-save states. */
  serverReachable: boolean;
  setServerReachable: (reachable: boolean) => void;
  refuseNextSend: () => void;
  matches: Matches;
  queue: QueueState;
  online: boolean;
  reload: () => void;
  addPoint: (matchId: string, side: Side) => void;
  undo: (matchId: string) => void;
  retry: () => void;
  /** Points and undos for one match, in order. */
  eventsFor: (matchId: string) => ScoreEvent[];
  /** How many points and undos for one match the server does not have yet. */
  waitingFor: (matchId?: string) => number;
}

const Context = createContext<Scorekeeper | null>(null);
const matchesKey = 'squilp-scorekeeper/matches';
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export interface ScorekeeperProviderProps {
  children: ReactNode;
  server?: MockServer;
  storage?: Storage;
  /** How often to try the server again after it could not be reached, in milliseconds. */
  retryEvery?: number;
}

export function ScorekeeperProvider({ children, server: given, storage = AsyncStorage, retryEvery = 10_000 }: ScorekeeperProviderProps) {
  const toast = useToast();
  const server = useMemo(() => given ?? new MockServer(), [given]);
  const queue = useMemo(() => new Queue(storage, server), [storage, server]);
  const [queueState, setQueueState] = useState<QueueState>(queue.current);
  const [matches, setMatches] = useState<Matches>({ state: 'loading', list: [], stale: false });
  const [deviceOnline, setDeviceOnline] = useState(true);
  const [serverReachable, setServerReachable] = useState(server.reachable);
  // A send that could not reach the server means offline too, even with signal.
  const unreachable = queueState.state === 'failed' && queueState.failure === 'unreachable';
  const online = deviceOnline && serverReachable && !unreachable;
  const wasOnline = useRef(online);

  useEffect(() => queue.subscribe(setQueueState), [queue]);
  useEffect(() => NetInfo.addEventListener((state) => setDeviceOnline(state.isConnected !== false)), []);


  const reload = useCallback(async () => {
    setMatches((current) => ({ ...current, state: current.list.length > 0 ? 'ready' : 'loading' }));
    try {
      const list = await server.matches();
      const loadedAt = Date.now();
      setMatches({ state: 'ready', list, loadedAt, stale: false });
      await storage.setItem(matchesKey, JSON.stringify({ list, loadedAt }));
    } catch {
      const saved = await storage.getItem(matchesKey);
      if (saved) {
        const { list, loadedAt } = JSON.parse(saved) as { list: Match[]; loadedAt: number };
        setMatches({ state: 'ready', list, loadedAt, stale: true });
      } else setMatches({ state: 'failed', list: [], stale: false });
    }
  }, [server, storage]);

  useEffect(() => {
    void queue.load().then(() => reload());
  }, [queue, reload]);

  // Sends what waited, and says so once when it went through.
  const sendWaiting = useCallback(async () => {
    const waiting = queue.waiting().length;
    await queue.send();
    if (waiting > 0 && queue.current.state === 'idle') toast.show({ message: 'Back online. Scores sent', tone: 'success' });
  }, [queue, toast]);

  // Back online: send what waited. A rejected send waits for the scorer.
  useEffect(() => {
    if (online && !wasOnline.current && queue.current.failure !== 'rejected') {
      void sendWaiting();
      if (matches.stale) void reload();
    }
    wasOnline.current = online;
  }, [online, queue, sendWaiting, matches.stale, reload]);

  // The server could not be reached while the device has signal: try again now and then.
  useEffect(() => {
    if (!unreachable || !deviceOnline || !serverReachable) return;
    const timer = setInterval(() => void sendWaiting(), retryEvery);
    return () => clearInterval(timer);
  }, [unreachable, deviceOnline, serverReachable, retryEvery, sendWaiting]);

  const add = useCallback(
    async (event: ScoreEvent) => {
      await queue.add(event);
      if (online && queue.current.failure !== 'rejected') void queue.send();
    },
    [queue, online],
  );

  const value = useMemo<Scorekeeper>(
    () => ({
      serverReachable,
      setServerReachable: (reachable) => {
        server.reachable = reachable;
        setServerReachable(reachable);
      },
      refuseNextSend: () => {
        server.failNext = true;
      },
      matches,
      queue: queueState,
      online,
      reload: () => void reload(),
      addPoint: (matchId, side) => void add({ id: newId(), matchId, kind: 'point', side, at: Date.now() }),
      undo: (matchId) => {
        const events = queueState.events.filter((event) => event.matchId === matchId);
        if (countedPoints(events).length > 0) void add({ id: newId(), matchId, kind: 'undo', at: Date.now() });
      },
      retry: () => void queue.send(),
      eventsFor: (matchId) => queueState.events.filter((event) => event.matchId === matchId),
      waitingFor: (matchId) => {
        const sent = new Set(queueState.sent);
        return queueState.events.filter((event) => !sent.has(event.id) && (!matchId || event.matchId === matchId)).length;
      },
    }),
    [server, serverReachable, matches, queueState, online, reload, add, queue],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useScorekeeper() {
  const value = useContext(Context);
  if (!value) throw new Error('useScorekeeper needs a ScorekeeperProvider above it');
  return value;
}
