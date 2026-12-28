import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { useLayoutEffect } from 'react';
import { act, create } from 'react-test-renderer';
import type { ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setupReactTestEnvironment } from '../../test/sheetTestUtils';

import { useBotCommandList } from './useBotCommandLists';

type Update =
  | { type: 'set'; ship: string; commands: unknown[] }
  | { type: 'gone'; ship: string }
  | { type: 'unknown' };

const mocks = vi.hoisted(() => {
  class BadResponseError extends Error {
    constructor(readonly status: number) {
      super(`HTTP ${status}`);
    }
  }
  return {
    queryClient: null as unknown as import('@tanstack/react-query').QueryClient,
    deskSupports: null as boolean | null,
    deskListeners: new Set<() => void>(),
    ownedBot: '~bus' as string | null,
    subscriptions: [] as {
      onUpdate: (update: Update, id?: number) => void;
      onRejected?: (error: unknown) => void;
      onQuit?: (landed?: Promise<void>) => void;
      resolve: (id: number) => void;
      reject: (error: unknown) => void;
    }[],
    reads: [] as {
      resolve: (lists: unknown) => void;
      reject: (error: unknown) => void;
    }[],
    trackError: vi.fn(),
    unsubscribe: vi.fn(),
    BadResponseError,
    DeskUnsupportedError: class DeskUnsupportedError extends Error {},
  };
});

vi.mock('@tloncorp/api', () => ({
  getDeskSupportsBotCommandsState: () => mocks.deskSupports,
  getStewardCommandLists: () =>
    new Promise((resolve, reject) => mocks.reads.push({ resolve, reject })),
  subscribeToStewardCommands: (
    onUpdate: (update: Update, id?: number) => void,
    onRejected?: (error: unknown) => void,
    onQuit?: (landed?: Promise<void>) => void
  ) =>
    new Promise<number>((resolve, reject) =>
      mocks.subscriptions.push({
        onUpdate,
        onRejected,
        onQuit,
        resolve,
        reject,
      })
    ),
  unsubscribe: mocks.unsubscribe,
  preSig: (ship: string) => (ship.startsWith('~') ? ship : `~${ship}`),
  BadResponseError: mocks.BadResponseError,
  DeskUnsupportedError: mocks.DeskUnsupportedError,
}));
vi.mock('@tloncorp/shared', () => ({
  get queryClient() {
    return mocks.queryClient;
  },
  createDevLogger: () => ({ trackError: mocks.trackError }),
}));
vi.mock('@tloncorp/shared/store', async () => {
  const { useSyncExternalStore } = await import('react');
  return {
    useDeskSupportsBotCommands: () =>
      useSyncExternalStore(
        (listener: () => void) => {
          mocks.deskListeners.add(listener);
          return () => mocks.deskListeners.delete(listener);
        },
        () => mocks.deskSupports
      ),
    useOwnedHarnessBotDm: () => mocks.ownedBot,
  };
});

setupReactTestEnvironment();

const HELP = { name: 'help', description: 'List commands', ownerOnly: false };
const FORGET = {
  name: 'forget',
  description: 'Forget a memory',
  hint: 'name',
  ownerOnly: true,
};

const channel = { type: 'dm', id: '~bus', contactId: '~bus' } as never;

let latest: unknown;
let renderer: ReactTestRenderer | null = null;

function Probe() {
  const list = useBotCommandList(channel);
  useLayoutEffect(() => {
    latest = list;
  });
  return null;
}

function mount() {
  act(() => {
    renderer = create(
      <QueryClientProvider client={mocks.queryClient}>
        <Probe />
      </QueryClientProvider>
    );
  });
}

function setDeskSupports(value: boolean | null) {
  act(() => {
    mocks.deskSupports = value;
    mocks.deskListeners.forEach((listener) => listener());
  });
}

// Lets promise callbacks and React Query's own scheduling run.
async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  });
}

beforeEach(() => {
  // As the app's: nothing goes stale with time.
  mocks.queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  });
  mocks.deskSupports = true;
  mocks.ownedBot = '~bus';
  mocks.subscriptions.length = 0;
  mocks.reads.length = 0;
  mocks.trackError.mockReset();
  mocks.unsubscribe.mockReset();
  latest = undefined;
});

afterEach(() => {
  act(() => renderer?.unmount());
  renderer = null;
  mocks.queryClient.clear();
});

describe('useBotCommandList', () => {
  it('reads only once the watch is taken, then follows the feed', async () => {
    mount();
    await settle();
    expect(mocks.subscriptions).toHaveLength(1);
    // The watch has not been taken, so no read has gone out.
    expect(mocks.reads).toHaveLength(0);

    mocks.subscriptions[0].resolve(4);
    await settle();
    expect(mocks.reads).toHaveLength(1);

    mocks.reads[0].resolve({ '~bus': [HELP], '~zod': [] });
    await settle();
    expect(latest).toEqual([HELP]);

    act(() =>
      mocks.subscriptions[0].onUpdate(
        { type: 'set', ship: '~bus', commands: [HELP, FORGET] },
        4
      )
    );
    await settle();
    expect(latest).toEqual([HELP, FORGET]);

    act(() => mocks.subscriptions[0].onUpdate({ type: 'unknown' }, 4));
    act(() =>
      mocks.subscriptions[0].onUpdate({ type: 'gone', ship: '~bus' }, 4)
    );
    await settle();
    expect(latest).toBeUndefined();
    expect(mocks.queryClient.getQueryData(['botCommandLists'])).toEqual({
      '~zod': [],
    });
  });

  it('a change during the read is not undone by it', async () => {
    mount();
    await settle();
    mocks.subscriptions[0].resolve(4);
    await settle();

    act(() =>
      mocks.subscriptions[0].onUpdate(
        { type: 'set', ship: '~bus', commands: [HELP, FORGET] },
        4
      )
    );
    mocks.reads[0].resolve({ '~bus': [HELP] });
    await settle();
    // The first read may predate the change, so it is made again.
    expect(mocks.reads).toHaveLength(2);
    mocks.reads[1].resolve({ '~bus': [HELP, FORGET] });
    await settle();
    expect(latest).toEqual([HELP, FORGET]);
  });

  it('reads again when the watch is opened again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      mount();
      await settle();
      mocks.subscriptions[0].resolve(4);
      await settle();
      mocks.reads[0].resolve({ '~bus': [HELP] });
      await settle();

      // Refused after it was sent: the feed opens it again after a pause.
      act(() => mocks.subscriptions[0].onRejected?.(new Error('nack')));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2_000);
      });
      expect(mocks.subscriptions).toHaveLength(2);
      mocks.subscriptions[1].resolve(5);
      await settle();
      expect(mocks.reads).toHaveLength(2);
      mocks.reads[1].resolve({ '~bus': [HELP, FORGET] });
      await settle();
      expect(latest).toEqual([HELP, FORGET]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reads again after a channel reset, and leaves the replayed watch alone', async () => {
    mount();
    await settle();
    mocks.subscriptions[0].resolve(4);
    await settle();
    mocks.reads[0].resolve({ '~bus': [HELP] });
    await settle();

    act(() => mocks.subscriptions[0].onQuit?.(Promise.resolve()));
    await settle();
    expect(mocks.reads).toHaveLength(2);
    mocks.reads[1].resolve({ '~bus': [HELP, FORGET] });
    await settle();
    expect(latest).toEqual([HELP, FORGET]);

    // No fact has named the replayed watch, and id 4 may now be another
    // subscription's.
    act(() => renderer?.unmount());
    renderer = null;
    await settle();
    expect(mocks.unsubscribe).not.toHaveBeenCalled();
  });

  it('reads again only once the replayed watch has landed', async () => {
    mount();
    await settle();
    mocks.subscriptions[0].resolve(4);
    await settle();
    mocks.reads[0].resolve({ '~bus': [HELP] });
    await settle();

    let land!: () => void;
    act(() =>
      mocks.subscriptions[0].onQuit?.(
        new Promise<void>((resolve) => (land = resolve))
      )
    );
    await settle();
    // The ship can change the list before the replayed watch is on it; a
    // read sent now could miss that change, and the feed would not send it.
    expect(mocks.reads).toHaveLength(1);

    land();
    await settle();
    expect(mocks.reads).toHaveLength(2);
    mocks.reads[1].resolve({ '~bus': [HELP, FORGET] });
    await settle();
    expect(latest).toEqual([HELP, FORGET]);
  });

  it('reads again when the DM reopens while the first read is out', async () => {
    mount();
    await settle();
    mocks.subscriptions[0].resolve(4);
    await settle();
    expect(mocks.reads).toHaveLength(1);

    act(() => renderer?.unmount());
    mount();
    await settle();
    expect(mocks.subscriptions).toHaveLength(2);
    // Answered from before the new watch; the ship changes the list after.
    mocks.reads[0].resolve({ '~bus': [HELP] });
    await settle();
    expect(mocks.reads).toHaveLength(1);

    mocks.subscriptions[1].resolve(5);
    await settle();
    expect(mocks.reads).toHaveLength(2);
    mocks.reads[1].resolve({ '~bus': [HELP, FORGET] });
    await settle();
    expect(latest).toEqual([HELP, FORGET]);
  });

  it('reads again when the channel resets while the first read is out', async () => {
    mount();
    await settle();
    mocks.subscriptions[0].resolve(4);
    await settle();
    expect(mocks.reads).toHaveLength(1);

    act(() => mocks.subscriptions[0].onQuit?.(Promise.resolve()));
    await settle();
    mocks.reads[0].resolve({ '~bus': [HELP] });
    await settle();
    expect(mocks.reads).toHaveLength(2);
    mocks.reads[1].resolve({ '~bus': [HELP, FORGET] });
    await settle();
    expect(latest).toEqual([HELP, FORGET]);
  });

  it('closes the watch it opened when the DM closes', async () => {
    mount();
    await settle();
    mocks.subscriptions[0].resolve(4);
    await settle();
    act(() => renderer?.unmount());
    renderer = null;
    await settle();
    expect(mocks.unsubscribe).toHaveBeenCalledWith(4);
  });

  it('sends nothing outside a DM with a Harness bot the user owns', async () => {
    mocks.ownedBot = null;
    mount();
    await settle();
    expect(mocks.subscriptions).toHaveLength(0);
    expect(mocks.reads).toHaveLength(0);
    expect(latest).toBeUndefined();
  });

  it('sends nothing on a desk known not to serve the lists', async () => {
    mocks.deskSupports = false;
    mount();
    await settle();
    expect(mocks.subscriptions).toHaveLength(0);
    expect(mocks.reads).toHaveLength(0);
    expect(latest).toBeUndefined();
  });

  it('waits for the desk version, and starts when it arrives', async () => {
    mocks.deskSupports = null;
    mount();
    await settle();
    expect(mocks.subscriptions).toHaveLength(0);
    expect(mocks.reads).toHaveLength(0);

    setDeskSupports(true);
    await settle();
    expect(mocks.subscriptions).toHaveLength(1);
    mocks.subscriptions[0].resolve(4);
    await settle();
    mocks.reads[0].resolve({ '~bus': [HELP] });
    await settle();
    expect(latest).toEqual([HELP]);
  });

  it('reports a read that keeps failing once and leaves the static list', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      mount();
      await settle();
      mocks.subscriptions[0].resolve(4);
      await settle();
      for (let read = 0; read < 3; read += 1) {
        expect(mocks.reads).toHaveLength(read + 1);
        expect(mocks.trackError).not.toHaveBeenCalled();
        mocks.reads[read].reject(new mocks.BadResponseError(500));
        await settle();
        await act(async () => {
          await vi.advanceTimersByTimeAsync(3_000);
        });
      }
      expect(mocks.reads).toHaveLength(3);
      expect(latest).toBeUndefined();
      expect(mocks.trackError).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reads again when it is turned back on without a remount', async () => {
    mount();
    await settle();
    mocks.subscriptions[0].resolve(4);
    await settle();
    mocks.reads[0].resolve({ '~bus': [HELP] });
    await settle();
    expect(latest).toEqual([HELP]);

    setDeskSupports(false);
    await settle();
    expect(latest).toBeUndefined();
    expect(mocks.unsubscribe).toHaveBeenCalledWith(4);

    setDeskSupports(true);
    await settle();
    expect(mocks.subscriptions).toHaveLength(2);
    expect(mocks.reads).toHaveLength(1);
    mocks.subscriptions[1].resolve(5);
    await settle();
    expect(mocks.reads).toHaveLength(2);
    mocks.reads[1].resolve({ '~bus': [HELP, FORGET] });
    await settle();
    expect(latest).toEqual([HELP, FORGET]);
  });

  it.each([
    ['a list', { '~bus': [HELP] }, [HELP]],
    ['an empty list', { '~bus': [] }, []],
  ])(
    'keeps %s it read when a later read fails, and reports that once',
    async (_, lists, expected) => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        mount();
        await settle();
        mocks.subscriptions[0].resolve(4);
        await settle();
        mocks.reads[0].resolve(lists);
        await settle();
        expect(latest).toEqual(expected);

        act(() => mocks.subscriptions[0].onQuit?.());
        await settle();
        for (let read = 1; read <= 3; read += 1) {
          expect(mocks.reads).toHaveLength(read + 1);
          mocks.reads[read].reject(new mocks.BadResponseError(500));
          await settle();
          await act(async () => {
            await vi.advanceTimersByTimeAsync(3_000);
          });
        }
        expect(mocks.reads).toHaveLength(4);
        expect(latest).toEqual(expected);
        expect(mocks.trackError).toHaveBeenCalledTimes(1);
      } finally {
        vi.useRealTimers();
      }
    }
  );

  it('a desk without the module refuses quietly and is not asked again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      mount();
      await settle();
      mocks.subscriptions[0].resolve(4);
      await settle();
      act(() => mocks.subscriptions[0].onRejected?.(new Error('nack')));
      mocks.reads[0].reject(new mocks.BadResponseError(404));
      await settle();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(120_000);
      });
      expect(mocks.subscriptions).toHaveLength(1);
      expect(mocks.reads).toHaveLength(1);
      expect(latest).toBeUndefined();
      expect(mocks.trackError).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('a desk that does not serve the lists is not an error', async () => {
    mount();
    await settle();
    mocks.subscriptions[0].resolve(4);
    await settle();
    mocks.reads[0].reject(new mocks.BadResponseError(404));
    await settle();
    expect(latest).toBeUndefined();
    expect(mocks.trackError).not.toHaveBeenCalled();
  });
});
