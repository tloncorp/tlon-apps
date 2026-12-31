import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import {
  BotCommandValuesError,
  getBotCommandValues,
} from '../client/stewardCommandsApi';
import {
  DeskUnsupportedError,
  internalConfigureClient,
  internalRemoveClient,
  setDeskSupportsCommandCompletions,
} from '../client/urbit';
import { Urbit } from '../http-api/Urbit';
import type { FetchEventSourceInit } from '../http-api/fetch-event-source';
import { configureLoggerFactory } from '../lib/logger';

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

function read(names = ['model', 'default'], index = 1) {
  return getBotCommandValues({
    bot: '~bus',
    address: 'dm/~zod',
    names,
    index,
  }).then(
    (result) => ({ result }),
    (error: unknown) => ({ error })
  );
}

function failure(outcome: { result: unknown } | { error: unknown }) {
  if (!('error' in outcome)) throw new Error('expected a failure');
  const error = outcome.error as BotCommandValuesError;
  expect(error).toBeInstanceOf(BotCommandValuesError);
  return { reason: error.reason, reported: error.reported };
}

beforeEach(() => {
  vi.useFakeTimers();
  sent = [];
  eventId = 0;
  streams.length = 0;
  trackError.mockReset();
  setDeskSupportsCommandCompletions(true);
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
        trackEvent: vi.fn(),
      }) as any
  );
});

afterEach(() => {
  internalRemoveClient();
  setDeskSupportsCommandCompletions(null);
  vi.useRealTimers();
});

test('watches the argument’s path and resolves with the values it knows', async () => {
  setup();
  const outcome = read();
  await flush();
  const [watch] = watches();
  expect(watch.app).toBe('steward');
  expect(watch.path).toBe(
    '/v1/commands/completions/~bus/~~dm~2f.~~zod/model/default/1'
  );
  deliver({
    id: watch.id,
    response: 'diff',
    json: {
      values: [
        { type: 'word', value: 'claude-fable-5-2', help: 'Claude Fable 5.2' },
        { type: 'ship', value: '~sampel' },
        { type: 'numb', value: 7 },
        { type: 'nest', value: 'chat/~zod/general' },
      ],
    },
  });
  await flush();
  expect(await outcome).toEqual({
    result: [
      { type: 'word', value: 'claude-fable-5-2', help: 'Claude Fable 5.2' },
      { type: 'ship', value: '~sampel' },
      { type: 'numb', value: 7 },
    ],
  });
  expect(trackError).not.toHaveBeenCalled();
});

test.each(['unavailable', 'invalid'] as const)(
  'an %s answer is a failure with that reason',
  async (reason) => {
    setup();
    const outcome = read(['forget']);
    await flush();
    deliver({ id: watches()[0].id, response: 'diff', json: { error: reason } });
    await flush();
    expect(failure(await outcome)).toEqual({ reason, reported: false });
  }
);

test('no answer in 30 seconds is a timeout', async () => {
  setup();
  const outcome = read();
  await flush();
  await vi.advanceTimersByTimeAsync(29_999);
  expect(watches()).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(1);
  await flush();
  expect(failure(await outcome)).toEqual({ reason: 'timeout', reported: true });
});

test('a kick before the answer is lost', async () => {
  setup();
  const outcome = read();
  await flush();
  deliver({ id: watches()[0].id, response: 'quit' });
  await flush();
  expect(failure(await outcome)).toEqual({ reason: 'lost', reported: false });
});

test('is refused unsent on a desk without completions', async () => {
  setup();
  setDeskSupportsCommandCompletions(false);
  const outcome = await read();
  expect('error' in outcome && outcome.error).toBeInstanceOf(
    DeskUnsupportedError
  );
  expect(watches()).toHaveLength(0);
});
