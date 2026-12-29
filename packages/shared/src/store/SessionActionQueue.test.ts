import { describe, expect, it, vi } from 'vitest';

const { listeners } = vi.hoisted(() => ({
  listeners: new Set<(session: { channelStatus: string } | null) => void>(),
}));

vi.mock('./session', () => ({
  getSession: () => ({ channelStatus: 'active' }),
  subscribeToSession: (
    cb: (session: { channelStatus: string } | null) => void
  ) => {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },
}));

vi.mock('./postActions/logger', () => ({
  logger: {
    log: vi.fn(),
    trackEvent: vi.fn(),
  },
}));

import { SessionActionQueue } from './SessionActionQueue';

describe('SessionActionQueue', () => {
  it('runs actions for different channels concurrently without head-of-line blocking', async () => {
    const queue = new SessionActionQueue();
    let releaseSlow!: (value: string) => void;
    const order: string[] = [];

    const slowPromise = queue.add(
      () =>
        new Promise<string>((resolve) => {
          order.push('slow:start');
          releaseSlow = (v) => {
            order.push('slow:end');
            resolve(v);
          };
        }),
      { channelId: 'chat/~slow/general' }
    );

    const fastResult = await queue.add(
      async () => {
        order.push('fast');
        return 'ok';
      },
      { channelId: 'chat/~healthy/general' }
    );

    expect(fastResult).toBe('ok');
    expect(order).toEqual(['slow:start', 'fast']);

    releaseSlow('late');
    expect(await slowPromise).toBe('late');
    expect(order).toEqual(['slow:start', 'fast', 'slow:end']);
  });

  it('keeps actions for the same channel strictly FIFO', async () => {
    const queue = new SessionActionQueue();
    let releaseFirst!: () => void;
    const order: string[] = [];

    const first = queue.add(
      () =>
        new Promise<void>((resolve) => {
          order.push('first:start');
          releaseFirst = () => {
            order.push('first:end');
            resolve();
          };
        }),
      { channelId: 'chat/~zod/general' }
    );

    const second = queue.add(
      async () => {
        order.push('second');
      },
      { channelId: 'chat/~zod/general' }
    );

    // Give microtasks a chance to run; second must wait behind first.
    await Promise.resolve();
    await Promise.resolve();
    expect(order).toEqual(['first:start']);

    releaseFirst();
    await Promise.all([first, second]);
    expect(order).toEqual(['first:start', 'first:end', 'second']);
  });

  it('pauses all lanes while disconnected and flushes on reconnect', async () => {
    const queue = new SessionActionQueue();
    queue.setConnectedFromSession({ channelStatus: 'disconnected' } as never);

    const ran: string[] = [];
    const p1 = queue.add(
      async () => {
        ran.push('a');
      },
      { channelId: 'chat/~a/one' }
    );
    const p2 = queue.add(
      async () => {
        ran.push('b');
      },
      { channelId: 'chat/~b/two' }
    );

    await Promise.resolve();
    await Promise.resolve();
    expect(ran).toEqual([]);

    for (const cb of listeners) {
      cb({ channelStatus: 'reconnected' });
    }
    await Promise.all([p1, p2]);
    expect(ran).toEqual(['a', 'b']);
  });
});
