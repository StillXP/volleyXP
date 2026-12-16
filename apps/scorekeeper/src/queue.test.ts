import { beforeEach, describe, expect, test } from '@jest/globals';
import { Queue, type Storage } from './queue';
import type { ScoreEvent } from './scoring';
import { MockServer } from './server';

class MemoryStorage implements Storage {
  readonly items = new Map<string, string>();
  async getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  async setItem(key: string, value: string) {
    this.items.set(key, value);
  }
}

let next = 0;
const point = (matchId = 'm1'): ScoreEvent => ({ id: `e${(next += 1)}`, matchId, kind: 'point', side: 'home', at: next });

let storage: MemoryStorage;
let server: MockServer;
let queue: Queue;
beforeEach(() => {
  storage = new MemoryStorage();
  server = new MockServer(undefined, 0);
  queue = new Queue(storage, server, () => 1000);
});

describe('the queue of points', () => {
  test('a point is stored on the device before it counts as entered', async () => {
    await queue.add(point());
    const again = new Queue(storage, server);
    expect((await again.load()).events).toHaveLength(1);
  });

  test('offline, points wait on the device; back online, they are sent in order', async () => {
    server.reachable = false;
    const [a, b] = [point(), point()];
    await queue.add(a);
    await queue.add(b);
    await queue.send();
    expect(queue.current).toMatchObject({ state: 'failed', failure: 'unreachable' });
    expect(queue.waiting()).toEqual([a, b]);

    server.reachable = true;
    await queue.send();
    expect(queue.current).toMatchObject({ state: 'idle', sent: [a.id, b.id], lastSentAt: 1000 });
    expect([...server.stored.keys()]).toEqual([a.id, b.id]);
  });

  test('a refused send keeps every point, and a retry sends them', async () => {
    server.failNext = true;
    await queue.add(point());
    await queue.send();
    expect(queue.current).toMatchObject({ state: 'failed', failure: 'rejected' });
    expect(queue.waiting()).toHaveLength(1);
    await queue.send();
    expect(queue.waiting()).toHaveLength(0);
  });

  test('the server never stores a point twice', async () => {
    const a = point();
    await queue.add(a);
    await Promise.all([queue.send(), queue.send()]);
    await server.send([a]);
    expect(server.stored.size).toBe(1);
  });

  test('waiting counts one match’s points', async () => {
    server.reachable = false;
    await queue.add(point('m1'));
    await queue.add(point('m2'));
    expect(queue.waiting('m2')).toHaveLength(1);
  });
});
