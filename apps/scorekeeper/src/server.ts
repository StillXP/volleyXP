import { indoor, beach, type MatchFormat, type ScoreEvent } from './scoring';

// A stand-in for VolleyXP's API (0132): it holds the matches and the points it
// has received, takes a while to answer, and can be made unreachable or made to
// fail, so the offline and couldn't-save states can be tried on any device.

export interface Match {
  id: string;
  home: string;
  away: string;
  court: string;
  startsAt: number;
  format: MatchFormat;
}

export interface Server {
  matches(): Promise<Match[]>;
  /** Takes points in order and returns the ids it has stored. A point it already has is not stored twice. */
  send(events: readonly ScoreEvent[]): Promise<string[]>;
}

export class ServerError extends Error {
  constructor(
    message: string,
    /** Unreachable can be retried as soon as the connection returns; rejected needs the scorer. */
    readonly reason: 'unreachable' | 'rejected',
  ) {
    super(message);
  }
}

const today = (hours: number, minutes = 0) => {
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date.getTime();
};

export const sampleMatches = (): Match[] => [
  { id: 'm1', home: 'Dig Deep', away: 'Net Gains VC', court: 'Court 1', startsAt: today(9), format: indoor },
  { id: 'm2', home: 'Sandstorm', away: 'Block Party', court: 'Court 2', startsAt: today(10, 30), format: indoor },
  { id: 'm3', home: 'Lopez/Reyes', away: 'Ace Ventura', court: 'Beach 1', startsAt: today(12), format: beach },
];

export class MockServer implements Server {
  reachable = true;
  /** Rejects the next send, as a server would refuse a point it cannot accept. */
  failNext = false;
  readonly stored = new Map<string, ScoreEvent>();

  constructor(
    private readonly data: Match[] = sampleMatches(),
    private readonly delay = 400,
  ) {}

  private async wait() {
    if (this.delay > 0) await new Promise((resolve) => setTimeout(resolve, this.delay));
    if (!this.reachable) throw new ServerError('The server could not be reached', 'unreachable');
  }

  async matches() {
    await this.wait();
    return this.data.map((match) => ({ ...match }));
  }

  async send(events: readonly ScoreEvent[]) {
    await this.wait();
    if (this.failNext) {
      this.failNext = false;
      throw new ServerError('The server refused the points', 'rejected');
    }
    for (const event of events) if (!this.stored.has(event.id)) this.stored.set(event.id, event);
    return events.map(({ id }) => id);
  }
}
