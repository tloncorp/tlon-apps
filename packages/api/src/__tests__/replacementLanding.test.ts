import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { subscribeToStewardModels } from '../client/stewardModelsApi';
import {
  type ReplacementLanding,
  internalConfigureClient,
  internalRemoveClient,
  subscribe,
} from '../client/urbit';
import { Urbit } from '../http-api/Urbit';
import type { FetchEventSourceInit } from '../http-api/fetch-event-source';

const streams = vi.hoisted(() => {
  vi.resetModules();
  return [] as { options: FetchEventSourceInit }[];
});

vi.mock('../http-api/fetch-event-source', () => ({
  fetchEventSource: vi.fn((_url: string, options: FetchEventSourceInit) => {
    streams.push({ options });
    void options.onopen?.(new Response(null, { status: 200 }), false);
    return new Promise<void>(() => {});
  }),
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { resolve, promise };
}

let eventId = 0;
let subscribePuts = 0;
let sent: { action: string; subscription?: number; path?: string }[] = [];
// The PUT of each subscribe after the first, which the test settles.
let replacementPut = deferred<Response>();

function setup() {
  const fetch = vi.fn((_url: unknown, options?: RequestInit) => {
    if (options?.method !== 'PUT') {
      return Promise.resolve(new Response('~zod', { status: 200 }));
    }
    const [message] = JSON.parse(String(options.body));
    sent.push(message);
    if (message.action === 'subscribe' && (subscribePuts += 1) > 1) {
      return replacementPut.promise;
    }
    return Promise.resolve(new Response(null, { status: 204 }));
  });
  const client = new Urbit('http://example.test', undefined, undefined, fetch);
  internalConfigureClient({
    shipName: '~zod',
    shipUrl: client.url,
    client,
    getCode: async () => 'code',
  });
  return client;
}

function kick(id: number) {
  eventId += 1;
  streams.at(-1)!.options.onmessage?.({
    id: String(eventId),
    event: '',
    data: JSON.stringify({ id, response: 'quit' }),
  });
}

async function stateOf(promise: Promise<void> | undefined) {
  if (!promise) return 'none';
  let state = 'pending';
  promise.then(
    () => (state = 'landed'),
    () => (state = 'failed')
  );
  await vi.advanceTimersByTimeAsync(0);
  return state;
}

async function watch(client: Urbit, oneShot = false) {
  const onQuit = vi.fn();
  const id = await subscribe({ app: 'a', path: '/live' }, () => {}, undefined, {
    onQuit,
    oneShot,
  });
  await vi.advanceTimersByTimeAsync(0);
  const end = (how: 'kick' | 'reset') =>
    how === 'kick' ? kick(id) : client.seamlessReset();
  return { onQuit, end };
}

beforeEach(() => {
  vi.useFakeTimers();
  eventId = 0;
  subscribePuts = 0;
  sent = [];
  streams.length = 0;
  replacementPut = deferred<Response>();
});

afterEach(() => {
  internalRemoveClient();
  vi.useRealTimers();
});

test.each(['kick', 'reset'] as const)(
  'after a %s, the owner hears when the replacement watch is accepted',
  async (how) => {
    const client = setup();
    const { onQuit, end } = await watch(client);
    end(how);
    expect(onQuit).toHaveBeenCalledTimes(1);
    const landed = onQuit.mock.calls[0][0] as Promise<void>;
    expect(subscribePuts).toBe(2);
    expect(await stateOf(landed)).toBe('pending');

    replacementPut.resolve(new Response(null, { status: 204 }));
    expect(await stateOf(landed)).toBe('landed');
  }
);

test('after a kick, the landing fails when the replacement is refused', async () => {
  const client = setup();
  const { onQuit, end } = await watch(client);
  end('kick');
  const landed = onQuit.mock.calls[0][0] as Promise<void>;
  replacementPut.resolve(new Response(null, { status: 500 }));
  expect(await stateOf(landed)).toBe('failed');
});

test('after a reset, a failed replacement stays pending while retrying and fails on close', async () => {
  const client = setup();
  const { onQuit, end } = await watch(client);
  end('reset');
  const landed = onQuit.mock.calls[0][0] as Promise<void>;
  replacementPut.resolve(new Response(null, { status: 500 }));
  expect(await stateOf(landed)).toBe('pending');

  await client.delete();
  expect(await stateOf(landed)).toBe('failed');
});

test('an ignored landing that fails is not an unhandled rejection', async () => {
  const unhandled = vi.fn();
  process.on('unhandledRejection', unhandled);
  try {
    const client = setup();
    const { end } = await watch(client);
    end('kick');
    replacementPut.resolve(new Response(null, { status: 500 }));
    await vi.advanceTimersByTimeAsync(0);
    await vi.waitFor(() => new Promise((resolve) => setImmediate(resolve)));
    expect(unhandled).not.toHaveBeenCalled();
  } finally {
    process.off('unhandledRejection', unhandled);
  }
});

test.each(['kick', 'reset'] as const)(
  'a one-shot ended by a %s gets no landing',
  async (how) => {
    const client = setup();
    const { onQuit, end } = await watch(client, true);
    end(how);
    expect(onQuit).toHaveBeenCalledTimes(1);
    expect(await stateOf(onQuit.mock.calls[0][0])).toBe('none');
    expect(subscribePuts).toBe(1);
  }
);

function outstanding(client: Urbit) {
  return (
    client as unknown as {
      outstandingSubscriptions: Map<number, { path: string }>;
    }
  ).outstandingSubscriptions;
}

const modelWatches = (client: Urbit) =>
  [...outstanding(client).values()].filter(
    (sub) => sub.path === '/v1/models/entries'
  ).length;
const unsubscribes = () => sent.filter((m) => m.action === 'unsubscribe');

async function quietModelsFeed() {
  const onQuit = vi.fn<[ReplacementLanding?], void>();
  await subscribeToStewardModels(() => {}, undefined, onQuit);
  await vi.advanceTimersByTimeAsync(0);
  return onQuit;
}

test('a quiet feed replaced by a reset can close the replacement, which the next reset then leaves closed', async () => {
  const client = setup();
  const onQuit = await quietModelsFeed();
  client.seamlessReset();
  replacementPut.resolve(new Response(null, { status: 204 }));
  await vi.advanceTimersByTimeAsync(0);
  expect(modelWatches(client)).toBe(1);

  const close = await onQuit.mock.calls[0][0]!;
  await close();
  expect(modelWatches(client)).toBe(0);
  expect(unsubscribes()).toHaveLength(1);

  sent = [];
  client.seamlessReset();
  await vi.advanceTimersByTimeAsync(0);
  expect(sent.filter((m) => m.action === 'subscribe')).toHaveLength(0);
});

test('a replacement closed after its id moved on leaves the subscription that took the id alone', async () => {
  const client = setup();
  const onQuit = await quietModelsFeed();
  client.seamlessReset();
  replacementPut.resolve(new Response(null, { status: 204 }));
  await vi.advanceTimersByTimeAsync(0);
  const close = await onQuit.mock.calls[0][0]!;
  await close();
  // A later reset restarts the ids, and another watch gets the one the
  // replacement had.
  client.seamlessReset();
  await subscribe({ app: 'a', path: '/other' }, () => {});
  await vi.advanceTimersByTimeAsync(0);
  const [otherId] = [...outstanding(client).keys()];

  await close();
  expect(unsubscribes()).toHaveLength(1);
  expect(outstanding(client).get(otherId)?.path).toBe('/other');
});

test('a replacement whose session has ended is not closed on the old channel', async () => {
  const client = setup();
  const onQuit = await quietModelsFeed();
  client.seamlessReset();
  replacementPut.resolve(new Response(null, { status: 204 }));
  await vi.advanceTimersByTimeAsync(0);
  const close = await onQuit.mock.calls[0][0]!;

  internalRemoveClient();
  sent = [];
  await close();
  expect(sent).toHaveLength(0);
});
