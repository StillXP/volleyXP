import type { ScoreEvent } from './scoring';
import { ServerError, type Server } from './server';

// The scorer's points, kept on the device until the server has them (0132).
// Every point is written to storage before it shows as entered, so closing the
// app or losing signal never loses one. Points are sent in the order entered.

export interface Storage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export type SendState = 'idle' | 'sending' | 'failed';

export interface QueueState {
  /** Every point and undo entered on this device, in order. */
  events: ScoreEvent[];
  /** The ids the server has. */
  sent: string[];
  state: SendState;
  /** Why the last send failed, when it did. */
  failure?: 'unreachable' | 'rejected';
  /** When the server last took points, in milliseconds. */
  lastSentAt?: number;
}

const key = 'squilp-scorekeeper/queue';
const empty = (): QueueState => ({ events: [], sent: [], state: 'idle' });

export class Queue {
  private state: QueueState = empty();
  private listeners = new Set<(state: QueueState) => void>();
  private sending?: Promise<void>;

  constructor(
    private readonly storage: Storage,
    private readonly server: Server,
    private readonly now: () => number = Date.now,
  ) {}

  /** Reads what was kept from the last session. */
  async load() {
    const saved = await this.storage.getItem(key);
    if (saved) this.set({ ...empty(), ...(JSON.parse(saved) as QueueState), state: 'idle' });
    return this.state;
  }

  get current() {
    return this.state;
  }

  subscribe(listener: (state: QueueState) => void) {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  /** Points for one match, entered here, that the server does not have yet. */
  waiting(matchId?: string) {
    const sent = new Set(this.state.sent);
    return this.state.events.filter((event) => !sent.has(event.id) && (!matchId || event.matchId === matchId));
  }

  private set(next: QueueState) {
    this.state = next;
    for (const listener of this.listeners) listener(next);
  }

  private async save(next: QueueState) {
    // The send state is not kept: a new session starts idle.
    const kept = { events: next.events, sent: next.sent, lastSentAt: next.lastSentAt };
    await this.storage.setItem(key, JSON.stringify(kept));
    this.set(next);
  }

  /** Keeps a point or an undo. It is stored before the promise resolves. */
  async add(event: ScoreEvent) {
    await this.save({ ...this.state, events: [...this.state.events, event] });
  }

  /** Sends what is waiting, once at a time. A send already going on is joined. */
  send(): Promise<void> {
    this.sending ??= this.sendWaiting().finally(() => {
      this.sending = undefined;
    });
    return this.sending;
  }

  private async sendWaiting() {
    const waiting = this.waiting();
    if (waiting.length === 0) {
      if (this.state.state !== 'idle') this.set({ ...this.state, state: 'idle', failure: undefined });
      return;
    }
    this.set({ ...this.state, state: 'sending', failure: undefined });
    try {
      const stored = await this.server.send(waiting);
      await this.save({ ...this.state, sent: [...new Set([...this.state.sent, ...stored])], state: 'idle', lastSentAt: this.now() });
      // Points entered while this send was going on.
      if (this.waiting().length > 0) await this.sendWaiting();
    } catch (error) {
      const failure = error instanceof ServerError ? error.reason : 'unreachable';
      this.set({ ...this.state, state: 'failed', failure });
    }
  }
}
