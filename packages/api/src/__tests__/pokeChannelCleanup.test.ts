import { afterEach, expect, test, vi } from 'vitest';

import { isTransientPresenceReceiptError } from '../client/lensApi';
import {
  internalConfigureClient,
  internalRemoveClient,
  poke,
} from '../client/urbit';
import {
  AuthError,
  PokeAckTimeoutError,
  ReapError,
  SSEBadResponseError,
} from '../http-api';
import { Urbit } from '../http-api/Urbit';
import type { FetchEventSourceInit } from '../http-api/fetch-event-source';

const streams = vi.hoisted(() => {
  vi.resetModules();
  return [] as { url: string; options: FetchEventSourceInit }[];
});

vi.mock('../http-api/fetch-event-source', () => ({
  fetchEventSource: vi.fn((url: string, options: FetchEventSourceInit) => {
    streams.push({ url, options });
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

afterEach(() => {
  internalRemoveClient();
  vi.useRealTimers();
  streams.length = 0;
});

test('a late old-channel PUT preserves the replacement poke acknowledgement handler', async () => {
  vi.useFakeTimers();
  const oldFirst = deferred<Response>();
  const oldSecond = deferred<Response>();
  const retry = deferred<Response>();
  let puts = 0;
  const fetch = vi.fn((_url: unknown, options?: RequestInit) =>
    options?.method === 'PUT'
      ? [oldFirst.promise, oldSecond.promise, retry.promise][puts++]
      : Promise.resolve(new Response('~sampel-palnet', { status: 200 }))
  );
  const client = new Urbit('http://example.test', undefined, undefined, fetch);
  internalConfigureClient({
    shipName: '~sampel-palnet',
    shipUrl: client.url,
    client,
    getCode: async () => 'code',
  });
  (client as any).sseClientInitialized = true;
  const originalChannel = client.channelId;
  const first = poke({ app: 'a', mark: 'm', json: 1 }).catch((e) => e);
  const second = poke({ app: 'a', mark: 'm', json: 2 }).catch((e) => e);

  // The second poke's 403 rotates the channel. The first is swept with a
  // ReapError, while the second retries using id 1 on the replacement channel.
  oldSecond.resolve(new Response(null, { status: 403 }));
  await vi.advanceTimersByTimeAsync(0);
  expect(await first).toBeInstanceOf(ReapError);
  expect(client.channelId).not.toBe(originalChannel);
  expect(puts).toBe(3);
  retry.resolve(new Response(null, { status: 204 }));
  await vi.advanceTimersByTimeAsync(0);
  expect(streams).toHaveLength(1);

  // The first poke's late failure must not remove the retry's handler just
  // because both requests used id 1. Deliver a real acknowledgement event.
  oldFirst.resolve(new Response(null, { status: 403 }));
  await vi.advanceTimersByTimeAsync(0);
  streams[0].options.onmessage?.({
    id: '1',
    event: '',
    data: JSON.stringify({ id: 1, response: 'poke', ok: 'ok' }),
  });
  await vi.advanceTimersByTimeAsync(30000);
  expect(await second).toBe(1);
});

test('private receipt nacks and presence diffs reach consumers without logging status text', async () => {
  const client = new Urbit(
    'http://example.test',
    undefined,
    undefined,
    async () => new Response(null, { status: 204 })
  );
  const text = 'Synthetic private status';
  const facts = vi.fn();
  const received = vi.fn();
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    client.verbose = true;
    client.on('fact', facts);
    (client as any).lastEventId = 1;
    await client.eventSource();
    const nack = client
      .poke({
        app: 'steward',
        mark: 'steward-presence-event-1',
        json: { detail: { text } },
      })
      .catch((err) => err);
    const send = (id: string, data: unknown) =>
      streams[0].options.onmessage?.({
        id,
        event: '',
        data: JSON.stringify(data),
      });
    send('1', { id: 2, response: 'poke', err: text });
    expect(await nack).toBe('Poke rejected');
    expect(isTransientPresenceReceiptError(await nack)).toBe(false);
    send('2', { id: 2, response: 'poke', err: text }); // late copy
    const subscription = await client.subscribe({
      app: 'presence',
      path: '/v1/updates',
      event: received,
    });
    send('3', { id: subscription, response: 'diff', json: { text } });
    expect(received).toHaveBeenCalledWith({ text }, 'json', subscription);
    const lens = await client.subscribe({
      app: 'steward',
      path: '/v1/lens',
      event: received,
    });
    const entry = { payload: { lens: { thinkingStream: [{ text }] } } };
    send('4', { id: lens, response: 'diff', json: { entry } });
    expect(received).toHaveBeenCalledWith({ entry }, 'json', lens);
    // A final diff can arrive after the subscription has been removed.
    send('5', { id: 100, response: 'diff', json: { entry } });
    expect(facts).toHaveBeenCalledTimes(5);
    expect(
      JSON.stringify([facts.mock.calls, error.mock.calls, log.mock.calls])
    ).not.toContain(text);
  } finally {
    log.mockRestore();
    error.mockRestore();
  }
});

test.each([400, 401, 403, 404, 429, 500, 503])(
  'passes the actual receipt PUT status %i to the queue after one attempt',
  async (status) => {
    const sent = vi.fn(
      async (_url: unknown, options?: RequestInit) =>
        new Response(null, { status: options?.method === 'PUT' ? status : 204 })
    );
    const client = new Urbit('http://example.test', undefined, undefined, sent);
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: client.url,
      client,
      getCode: async () => 'code',
    });
    const error = await poke({
      app: 'steward',
      mark: 'steward-presence-event-1',
      json: {},
    }).catch((e) => e);
    expect(error).toMatchObject({ name: 'ChannelPutError', status });
    expect(sent).toHaveBeenCalledTimes(1);
    expect(isTransientPresenceReceiptError(error)).toBe(status >= 500);
  }
);

test('an invalid session never reauthenticates or resends a private receipt', async () => {
  const client = new Urbit(
    'http://example.test',
    undefined,
    undefined,
    async () => new Response(null, { status: 204 })
  );
  const error = new AuthError('invalid session');
  const sent = vi.spyOn(client, 'poke').mockRejectedValue(error);
  const getCode = vi.fn(async () => 'code');
  internalConfigureClient({
    shipName: '~zod',
    shipUrl: client.url,
    client,
    getCode,
  });
  await expect(
    poke({ app: 'steward', mark: 'steward-presence-event-1', json: {} })
  ).rejects.toBe(error);
  expect(sent).toHaveBeenCalledTimes(1);
  expect(getCode).not.toHaveBeenCalled();
});

test.each([403, 500, 503])(
  'retains SSE HTTP %i for a receipt awaiting its ack',
  async (status) => {
    const client = new Urbit(
      'http://example.test',
      undefined,
      undefined,
      async () => new Response(null, { status: 204 })
    );
    (client as any).lastEventId = 1;
    await client.eventSource();
    const stream = streams.at(-1)!;
    const waiting = client
      .poke({ app: 'steward', mark: 'steward-presence-event-1', json: {} })
      .catch((e) => e);
    const failedStream = new SSEBadResponseError('channel unavailable', status);
    await Promise.resolve();
    stream.options.onerror?.(failedStream);
    expect(await waiting).toBe(failedStream);
    expect(isTransientPresenceReceiptError(failedStream)).toBe(status >= 500);
  }
);

test('an ack timeout allows a bounded retry and a channel reap is ambiguous', () => {
  expect(isTransientPresenceReceiptError(new PokeAckTimeoutError(30000))).toBe(
    true
  );
  expect(
    isTransientPresenceReceiptError(new ReapError('Channel was reaped'))
  ).toBe(false);
});

test('a private receipt waiting for an existing login is discarded if that login replaces the account', async () => {
  const code = deferred<string>();
  const client = new Urbit(
    'http://example.test',
    undefined,
    undefined,
    async () => new Response(null, { status: 204 })
  );
  const sent = vi
    .spyOn(client, 'poke')
    .mockRejectedValueOnce(new AuthError('invalid session'))
    .mockResolvedValue(1);
  const getCode = vi.fn(() => code.promise);
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(null, {
          headers: { 'set-cookie': 'urbauth=fixture; Path=/' },
        })
    )
  );
  try {
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: client.url,
      client,
      getCode,
      onAuthCookieChange: () => internalRemoveClient(),
    });
    const ordinary = poke({
      app: 'activity',
      mark: 'activity-action-2',
      json: {},
    }).catch(() => {});
    await vi.waitFor(() => expect(getCode).toHaveBeenCalledTimes(1));
    const receipt = poke({
      app: 'steward',
      mark: 'steward-presence-event-1',
      json: {},
    }).catch((e) => e);
    code.resolve('fixture');
    await ordinary;
    expect(await receipt).toBeInstanceOf(Error);
    expect(sent.mock.calls.map(([params]) => params.mark)).not.toContain(
      'steward-presence-event-1'
    );
  } finally {
    vi.unstubAllGlobals();
  }
});
