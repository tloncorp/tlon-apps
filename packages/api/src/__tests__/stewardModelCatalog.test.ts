import { slav } from '@urbit/aura';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import {
  BotModelReadError,
  getBotModelListing,
  getBotModelProviders,
} from '../client/stewardModelsApi';
import {
  DeskUnsupportedError,
  internalConfigureClient,
  internalRemoveClient,
  setDeskSupportsBotModels,
} from '../client/urbit';
import { Urbit } from '../http-api/Urbit';
import type { FetchEventSourceInit } from '../http-api/fetch-event-source';
import { configureLoggerFactory } from '../lib/logger';
import { AnalyticsEvent } from '../types/analytics';
import { encodeString } from '../urbit/utils';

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

type Sent = { id: number; action: string; path?: string } & Record<
  string,
  unknown
>;

const trackError = vi.fn();
const trackEvent = vi.fn();
let sent: Sent[] = [];
let eventId = 0;

function setup() {
  const fetch = vi.fn((url: unknown, options?: RequestInit) => {
    if (options?.method !== 'PUT') {
      return Promise.resolve(new Response('~zod', { status: 200 }));
    }
    sent.push(...(JSON.parse(String(options.body)) as Sent[]));
    return Promise.resolve(new Response(null, { status: 204 }));
  });
  const client = new Urbit('http://example.test', undefined, undefined, fetch);
  internalConfigureClient({
    shipName: '~zod',
    shipUrl: client.url,
    client,
    getCode: async () => 'code',
  });
}

function deliver(data: Record<string, unknown>) {
  eventId += 1;
  streams.at(-1)!.options.onmessage?.({
    id: String(eventId),
    event: '',
    data: JSON.stringify(data),
  });
}

const watches = () => sent.filter((m) => m.action === 'subscribe');

async function flush() {
  for (let i = 0; i < 10; i += 1) {
    await vi.advanceTimersByTimeAsync(0);
  }
}

function settled<T>(read: Promise<T>) {
  return read.then(
    (result) => ({ result }),
    (error: unknown) => ({ error })
  );
}

function readProviders(signal?: AbortSignal) {
  return settled(
    getBotModelProviders({ bot: '~bus', address: 'dm/~zod', signal })
  );
}

function failure(outcome: { result: unknown } | { error: unknown }) {
  if (!('error' in outcome)) throw new Error('expected a failure');
  const error = outcome.error as BotModelReadError;
  expect(error).toBeInstanceOf(BotModelReadError);
  return { reason: error.reason, reported: error.reported };
}

beforeEach(() => {
  vi.useFakeTimers();
  sent = [];
  eventId = 0;
  streams.length = 0;
  trackError.mockReset();
  trackEvent.mockReset();
  setDeskSupportsBotModels(true);
  configureLoggerFactory(
    () =>
      ({
        ...console,
        log: () => {},
        error: () => {},
        debug: () => {},
        crumb: () => {},
        sensitiveCrumb: () => {},
        trackError,
        trackEvent,
      }) as any
  );
});

afterEach(() => {
  internalRemoveClient();
  setDeskSupportsBotModels(null);
  vi.useRealTimers();
});

describe('encodeString', () => {
  // Expected values follow ++wood in hoon.hoon: a-z, 0-9 and - as
  // themselves, space as ., . as ~., ~ as ~~, and any other code point as ~,
  // its lowercase hex and a closing dot; the whole behind ~~.
  test.each([
    ['dm/~zod', '~~dm~2f.~~zod'],
    ['openrouter', '~~openrouter'],
    ['a b', '~~a.b'],
    ['v1.2', '~~v1~.2'],
    ['A_Z', '~~~41.~5f.~5a.'],
    ['chat/~zod/general-1', '~~chat~2f.~~zod~2f.general-1'],
    ['é', '~~~e9.'],
    ['😀', '~~~1f600.'],
  ])('%j is %s', (text, knot) => {
    expect(encodeString(text)).toBe(knot);
    expect(slav('t', knot)).toBe(
      new TextEncoder()
        .encode(text)
        .reduceRight((atom, byte) => (atom << 8n) | BigInt(byte), 0n)
    );
  });
});

describe('getBotModelProviders', () => {
  test('watches the encoded path with a fresh id and resolves with the offer', async () => {
    setup();
    const first = readProviders();
    await flush();
    const [watch] = watches();
    expect(watch.app).toBe('steward');
    expect(watch.path).toMatch(
      /^\/v1\/models\/catalog\/~bus\/0v[0-9a-v.]+\/providers\/~~dm~2f\.~~zod$/
    );
    deliver({
      id: watch.id,
      response: 'diff',
      json: { providers: { providers: ['openrouter'], zdr: true } },
    });
    await flush();
    expect(await first).toEqual({
      result: { type: 'providers', providers: ['openrouter'], zdr: true },
    });

    const second = readProviders();
    await flush();
    expect(watches()[1].path).not.toBe(watch.path);
    deliver({
      id: watches()[1].id,
      response: 'diff',
      json: { error: { type: 'unavailable', message: '' } },
    });
    await flush();
    expect(await second).toEqual({
      result: { type: 'error', problem: 'unavailable', message: '' },
    });
    expect(trackError).not.toHaveBeenCalled();
  });

  test('a refused watch is a nack the client has reported', async () => {
    setup();
    const read = readProviders();
    await flush();
    deliver({ id: watches()[0].id, response: 'subscribe', err: 'no' });
    await flush();
    expect(failure(await read)).toEqual({ reason: 'nack', reported: true });
    expect(trackError).toHaveBeenCalledTimes(1);
  });

  test('a kick before the answer is lost and not yet reported', async () => {
    setup();
    const read = readProviders();
    await flush();
    deliver({ id: watches()[0].id, response: 'quit' });
    await flush();
    expect(failure(await read)).toEqual({ reason: 'lost', reported: false });
    expect(trackError).not.toHaveBeenCalled();
  });

  test('no answer in 30 seconds is a timeout the client has counted', async () => {
    setup();
    const read = readProviders();
    await flush();
    const timeouts = () =>
      trackEvent.mock.calls.filter(
        ([event]) => event === AnalyticsEvent.ErrorSubscribeOnceTimeout
      );
    await vi.advanceTimersByTimeAsync(29_999);
    expect(timeouts()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    await flush();
    expect(failure(await read)).toEqual({ reason: 'timeout', reported: true });
    expect(timeouts()).toHaveLength(1);
    expect(trackError).not.toHaveBeenCalled();
  });

  test('an abort ends the read and its watch, unreported', async () => {
    setup();
    const controller = new AbortController();
    const read = readProviders(controller.signal);
    await flush();
    controller.abort();
    await flush();
    expect(failure(await read)).toEqual({ reason: 'aborted', reported: false });
    expect(sent.filter((m) => m.action === 'unsubscribe')).toEqual([
      expect.objectContaining({ subscription: watches()[0].id }),
    ]);
    expect(trackError).not.toHaveBeenCalled();
  });

  test('an aborted signal sends nothing', async () => {
    setup();
    const controller = new AbortController();
    controller.abort();
    const read = readProviders(controller.signal);
    await flush();
    expect(failure(await read)).toEqual({ reason: 'aborted', reported: false });
    expect(watches()).toHaveLength(0);
  });

  test('is refused unsent on a desk without the models module', async () => {
    setup();
    setDeskSupportsBotModels(false);
    const outcome = await readProviders();
    expect('error' in outcome && outcome.error).toBeInstanceOf(
      DeskUnsupportedError
    );
    expect(watches()).toHaveLength(0);
  });
});

describe('getBotModelListing', () => {
  function readListing(signal?: AbortSignal) {
    return settled(
      getBotModelListing({
        bot: '~bus',
        provider: 'openrouter',
        address: 'dm/~zod',
        signal,
      })
    );
  }

  test('times out after 30 seconds with no answer', async () => {
    setup();
    const read = readListing();
    await flush();
    await vi.advanceTimersByTimeAsync(29_999);
    expect(watches()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    await flush();
    expect(failure(await read)).toEqual({ reason: 'timeout', reported: true });
  });

  test('ends its watch on the caller’s abort', async () => {
    setup();
    const controller = new AbortController();
    const read = readListing(controller.signal);
    await flush();
    controller.abort();
    await flush();
    expect(failure(await read)).toEqual({ reason: 'aborted', reported: false });
    expect(sent.filter((m) => m.action === 'unsubscribe')).toEqual([
      expect.objectContaining({ subscription: watches()[0].id }),
    ]);
  });

  test('watches the provider’s encoded path and resolves with its models', async () => {
    setup();
    const read = settled(
      getBotModelListing({
        bot: '~bus',
        provider: 'openrouter',
        address: 'dm/~zod',
      })
    );
    await flush();
    const [watch] = watches();
    expect(watch.path).toMatch(
      /^\/v1\/models\/catalog\/~bus\/0v[0-9a-v.]+\/models\/~~openrouter\/~~dm~2f\.~~zod$/
    );
    const models = [
      {
        id: 'vendor/model-a',
        name: 'Model A',
        price: { prompt: '0.000003', completion: '0.000015' },
      },
      { id: 'vendor/model-b', name: '', price: null },
    ];
    deliver({
      id: watch.id,
      response: 'diff',
      json: {
        models: { provider: 'openrouter', models, partial: true, zdr: false },
      },
    });
    await flush();
    expect(await read).toEqual({
      result: {
        type: 'models',
        provider: 'openrouter',
        models,
        partial: true,
        zdr: false,
      },
    });
  });

  test('passes the bot’s refusal on with its text', async () => {
    setup();
    const read = settled(
      getBotModelListing({ bot: '~bus', provider: 'xai', address: 'dm/~zod' })
    );
    await flush();
    deliver({
      id: watches()[0].id,
      response: 'diff',
      json: { error: { type: 'refused', message: 'No key for xai.' } },
    });
    await flush();
    expect(await read).toEqual({
      result: { type: 'error', problem: 'refused', message: 'No key for xai.' },
    });
  });
});
