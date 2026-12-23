import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import {
  StewardModelEditError,
  editStewardModel,
} from '../client/stewardModelsApi';
import {
  internalConfigureClient,
  internalRemoveClient,
  scry,
  subscribe,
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

type Sent = { id: number; action: string; path?: string; json?: any } & Record<
  string,
  unknown
>;

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { resolve, promise };
}

const trackError = vi.fn();
const onQuitOrReset = vi.fn();
let sent: Sent[] = [];
let eventId = 0;

const ok = () => Promise.resolve(new Response(null, { status: 204 }));

/**
 * A real client whose channel PUTs the test can hold or fail. `answer`
 * decides each PUT's response; left out, the PUT succeeds.
 */
function setup(answer?: (message: Sent) => Promise<Response> | undefined) {
  const fetch = vi.fn((_url: unknown, options?: RequestInit) => {
    if (options?.method !== 'PUT') {
      if (String(_url).includes('/~/scry/')) {
        return Promise.resolve(new Response(null, { status: 403 }));
      }
      return Promise.resolve(new Response('~zod', { status: 200 }));
    }
    const messages = JSON.parse(String(options.body)) as Sent[];
    sent.push(...messages);
    return answer?.(messages[0]) ?? ok();
  });
  const client = new Urbit('http://example.test', undefined, undefined, fetch);
  internalConfigureClient({
    shipName: '~zod',
    shipUrl: client.url,
    client,
    getCode: async () => 'code',
    onQuitOrReset,
  });
  return client;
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
// Opening a channel pokes %hood first.
const pokes = () =>
  sent.filter((m) => m.action === 'poke' && m.app === 'steward');
const unsubscribes = () => sent.filter((m) => m.action === 'unsubscribe');

async function flush() {
  for (let i = 0; i < 10; i += 1) {
    await vi.advanceTimersByTimeAsync(0);
  }
}

function edit(signal?: AbortSignal) {
  return editStewardModel({
    bot: '~bus',
    address: 'dm/~zod',
    choice: { provider: 'openrouter', model: 'some/model' },
    signal,
  }).then(
    (result) => ({ result }),
    (error: StewardModelEditError) => ({ error })
  );
}

function failure(outcome: Awaited<ReturnType<typeof edit>>) {
  if (!('error' in outcome)) throw new Error('expected a failure');
  return { reason: outcome.error.reason, reported: outcome.error.reported };
}

beforeEach(() => {
  vi.useFakeTimers();
  sent = [];
  eventId = 0;
  streams.length = 0;
  trackError.mockReset();
  onQuitOrReset.mockReset();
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
        trackEvent: () => {},
      }) as any
  );
});

afterEach(() => {
  internalRemoveClient();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('pokes only after the watch is accepted, and resolves with the answer', async () => {
  const watchPut = deferred<Response>();
  setup((message) =>
    message.action === 'subscribe' ? watchPut.promise : undefined
  );
  const result = edit();
  await flush();
  expect(watches()).toHaveLength(1);
  expect(watches()[0].path).toMatch(/^\/v1\/models\/request\/~bus\/0v/);
  expect(pokes()).toHaveLength(0);

  watchPut.resolve(new Response(null, { status: 204 }));
  await flush();
  expect(pokes()).toHaveLength(1);
  const [poke] = pokes();
  expect(poke.json).toEqual({
    edit: {
      requestId: expect.stringMatching(/^0v/),
      bot: '~bus',
      action: {
        set: {
          address: 'dm/~zod',
          choice: { provider: 'openrouter', model: 'some/model' },
        },
      },
    },
  });
  expect(watches()[0].path).toBe(
    `/v1/models/request/~bus/${poke.json.edit.requestId}`
  );

  deliver({ id: poke.id, response: 'poke', ok: 'ok' });
  deliver({
    id: watches()[0].id,
    response: 'diff',
    json: {
      requestId: poke.json.edit.requestId,
      body: { type: 'ok', message: '' },
    },
  });
  await flush();
  expect(await result).toEqual({ result: { type: 'ok', message: '' } });
  expect(unsubscribes()).toEqual([
    expect.objectContaining({ subscription: watches()[0].id }),
  ]);
  expect(trackError).not.toHaveBeenCalled();
});

test('clears with a clear action and passes the bot’s refusal on', async () => {
  setup();
  const result = editStewardModel({
    bot: '~bus',
    address: 'dm/~zod',
    choice: null,
  });
  await flush();
  const [poke] = pokes();
  expect(poke.json.edit.action).toEqual({ clear: { address: 'dm/~zod' } });
  deliver({ id: poke.id, response: 'poke', ok: 'ok' });
  deliver({
    id: watches()[0].id,
    response: 'diff',
    json: {
      requestId: poke.json.edit.requestId,
      body: { type: 'error', errorType: 'refused', message: 'Not that one' },
    },
  });
  await expect(result).resolves.toEqual({
    type: 'error',
    errorType: 'refused',
    message: 'Not that one',
  });
});

test('a refused poke is a nack the client has reported', async () => {
  setup();
  const result = edit();
  await flush();
  deliver({ id: pokes()[0].id, response: 'poke', err: 'bad bot' });
  await flush();
  expect(failure(await result)).toEqual({ reason: 'nack', reported: true });
  expect(trackError).toHaveBeenCalledTimes(1);
  expect(unsubscribes()).toHaveLength(1);
});

test('a refused watch is a nack before the poke and never sends it', async () => {
  const watchPut = deferred<Response>();
  const client = setup((message) =>
    message.action === 'subscribe' ? watchPut.promise : undefined
  );
  // An open channel, so the refusal can arrive before the PUT settles.
  const opening = client.poke({ app: 'hood', mark: 'helm-hi', json: '' });
  await flush();
  deliver({ id: 1, response: 'poke', ok: 'ok' });
  await opening;
  const result = edit();
  await flush();
  deliver({ id: watches()[0].id, response: 'subscribe', err: 'no' });
  watchPut.resolve(new Response(null, { status: 204 }));
  await flush();
  expect(failure(await result)).toEqual({ reason: 'nack', reported: true });
  expect(trackError).toHaveBeenCalledTimes(1);
  expect(pokes()).toHaveLength(0);
  expect(watches()).toHaveLength(1);
  expect(unsubscribes()).toHaveLength(0);
});

test('a watch refused after the poke went out leaves the change unknown', async () => {
  setup();
  const result = edit();
  await flush();
  expect(pokes()).toHaveLength(1);
  deliver({ id: watches()[0].id, response: 'subscribe', err: 'late' });
  await flush();
  expect(failure(await result)).toEqual({ reason: 'lost', reported: true });
  // The watch's report only; the poke it cancelled is not reported again.
  expect(trackError).toHaveBeenCalledTimes(1);
  expect(watches()).toHaveLength(1);
  expect(unsubscribes()).toHaveLength(0);
});

test('times out with no answer, unreported, and closes the watch', async () => {
  setup();
  const result = edit();
  await flush();
  deliver({ id: pokes()[0].id, response: 'poke', ok: 'ok' });
  await vi.advanceTimersByTimeAsync(59_999);
  expect(unsubscribes()).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(1);
  await flush();
  expect(failure(await result)).toEqual({ reason: 'timeout', reported: false });
  expect(trackError).not.toHaveBeenCalled();
  expect(unsubscribes()).toEqual([
    expect.objectContaining({ subscription: watches()[0].id }),
  ]);
});

test('an unacknowledged poke is a timeout the client has reported', async () => {
  setup();
  const result = edit();
  await flush();
  await vi.advanceTimersByTimeAsync(30_000);
  await flush();
  expect(failure(await result)).toEqual({ reason: 'timeout', reported: true });
  expect(trackError).toHaveBeenCalledTimes(1);
});

test('a kick before the answer is lost, with no resubscribe and no resync', async () => {
  setup();
  const result = edit();
  await flush();
  deliver({ id: pokes()[0].id, response: 'poke', ok: 'ok' });
  deliver({ id: watches()[0].id, response: 'quit' });
  await flush();
  expect(failure(await result)).toEqual({ reason: 'lost', reported: false });
  await vi.advanceTimersByTimeAsync(60_000);
  expect(watches()).toHaveLength(1);
  expect(unsubscribes()).toHaveLength(0);
  expect(onQuitOrReset).not.toHaveBeenCalled();
  expect(trackError).not.toHaveBeenCalled();
});

test('a channel reset before the answer is lost and not replayed', async () => {
  const client = setup();
  const result = edit();
  await flush();
  deliver({ id: pokes()[0].id, response: 'poke', ok: 'ok' });
  client.seamlessReset();
  await flush();
  expect(failure(await result)).toEqual({ reason: 'lost', reported: false });
  await vi.advanceTimersByTimeAsync(60_000);
  expect(watches()).toHaveLength(1);
  expect(unsubscribes()).toHaveLength(0);
});

test('cleanup waiting on a login leaves the subscription that took its id alone', async () => {
  const login = deferred<Response>();
  vi.stubGlobal(
    'fetch',
    vi.fn(() => login.promise)
  );
  const client = setup();
  const state = client as unknown as {
    outstandingSubscriptions: Map<number, { path: string }>;
  };
  await subscribe({ app: 'a', path: '/first' }, () => {});
  const result = edit();
  await flush();
  const watchId = watches()[1].id;
  deliver({ id: pokes()[0].id, response: 'poke', ok: 'ok' });
  await flush();
  // Opened after the edit's watch, so a rotation replays it under that id.
  await subscribe({ app: 'a', path: '/second' }, () => {});
  // A scry refused with 403 starts a login that the cleanup then waits on.
  const scrying = scry({ app: 'a', path: '/x' }).catch(() => undefined);
  await flush();

  deliver({
    id: watchId,
    response: 'diff',
    json: { requestId: '0v1', body: { type: 'ok', message: '' } },
  });
  await flush();
  expect(await result).toEqual({ result: { type: 'ok', message: '' } });

  login.resolve(
    new Response(null, {
      status: 200,
      headers: { 'set-cookie': 'urbauth=fresh; Path=/' },
    })
  );
  await flush();
  await scrying;
  await flush();
  expect(state.outstandingSubscriptions.get(watchId)?.path).toBe('/second');
  expect(unsubscribes()).toHaveLength(0);
});

test('a 403 that rotates the channel does not send the edit again', async () => {
  let pokePuts = 0;
  setup((message) =>
    message.action === 'poke' && (pokePuts += 1) === 1
      ? Promise.resolve(new Response(null, { status: 403 }))
      : undefined
  );
  const result = edit();
  await flush();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(failure(await result)).toEqual({ reason: 'lost', reported: false });
  expect(pokes()).toHaveLength(1);
  expect(watches()).toHaveLength(1);
  expect(trackError).not.toHaveBeenCalled();
});

test('an abort closes the watch once it has landed, and reports nothing', async () => {
  const watchPut = deferred<Response>();
  setup((message) =>
    message.action === 'subscribe' ? watchPut.promise : undefined
  );
  const controller = new AbortController();
  const result = edit(controller.signal);
  await flush();
  controller.abort();
  expect(failure(await result)).toEqual({ reason: 'aborted', reported: false });
  expect(unsubscribes()).toHaveLength(0);
  watchPut.resolve(new Response(null, { status: 204 }));
  await flush();
  expect(pokes()).toHaveLength(0);
  expect(unsubscribes()).toEqual([
    expect.objectContaining({ subscription: watches()[0].id }),
  ]);
  expect(trackError).not.toHaveBeenCalled();
});

test('an already aborted signal sends nothing', async () => {
  setup();
  const controller = new AbortController();
  controller.abort();
  const result = edit(controller.signal);
  await flush();
  expect(failure(await result)).toEqual({ reason: 'aborted', reported: false });
  expect(sent).toHaveLength(0);
});

test('an abort while a login is under way sends nothing once it ends', async () => {
  const login = deferred<Response>();
  vi.stubGlobal(
    'fetch',
    vi.fn(() => login.promise)
  );
  setup();
  // A scry refused with 403 starts a login that every request then waits on.
  const scrying = scry({ app: 'steward', path: '/v1/models' }).catch(
    () => undefined
  );
  await flush();
  const controller = new AbortController();
  const result = edit(controller.signal);
  await flush();
  controller.abort();
  login.resolve(
    new Response(null, {
      status: 200,
      headers: { 'set-cookie': 'urbauth=fresh; Path=/' },
    })
  );
  await flush();
  await scrying;
  expect(failure(await result)).toEqual({ reason: 'aborted', reported: false });
  await vi.advanceTimersByTimeAsync(60_000);
  expect(sent).toHaveLength(0);
});

function outstanding(client: Urbit) {
  return (
    client as unknown as {
      outstandingSubscriptions: Map<number, { path: string }>;
    }
  ).outstandingSubscriptions;
}

test("a logout ends a pending edit, and nothing reaches the next account's client", async () => {
  setup();
  const result = edit();
  await flush();
  const watchId = watches()[0].id;
  deliver({ id: pokes()[0].id, response: 'poke', ok: 'ok' });
  await flush();

  let outcome: Awaited<typeof result> | undefined;
  void result.then((settled) => (outcome = settled));
  internalRemoveClient();
  await flush();
  const atLogout = outcome;

  sent = [];
  const next = setup();
  await subscribe({ app: 'a', path: '/next' }, () => {});
  // The replacement's own numbering hands it the old watch's id.
  expect(outstanding(next).get(watchId)?.path).toBe('/next');
  // Past the edit's deadline, where its cleanup would have run.
  await vi.advanceTimersByTimeAsync(60_000);
  await flush();
  expect(pokes()).toHaveLength(0);
  expect(unsubscribes()).toHaveLength(0);
  expect(outstanding(next).get(watchId)?.path).toBe('/next');
  expect(atLogout && failure(atLogout)).toEqual({
    reason: 'aborted',
    reported: false,
  });
  expect(trackError).not.toHaveBeenCalled();
});

test("a logout while the watch's request is out sends no poke to the next account", async () => {
  const watchPut = deferred<Response>();
  setup((message) =>
    message.action === 'subscribe' ? watchPut.promise : undefined
  );
  const result = edit();
  await flush();
  expect(watches()).toHaveLength(1);

  let outcome: Awaited<typeof result> | undefined;
  void result.then((settled) => (outcome = settled));
  internalRemoveClient();
  await flush();
  const atLogout = outcome;

  sent = [];
  const next = setup();
  await subscribe({ app: 'a', path: '/next' }, () => {});
  watchPut.resolve(new Response(null, { status: 204 }));
  await vi.advanceTimersByTimeAsync(60_000);
  await flush();
  expect(pokes()).toHaveLength(0);
  expect(unsubscribes()).toHaveLength(0);
  expect([...outstanding(next).values()].map((s) => s.path)).toEqual(['/next']);
  expect(atLogout && failure(atLogout)).toEqual({
    reason: 'aborted',
    reported: false,
  });
});

test("cleanup still waiting on the watch's request leaves a switched-to account's client alone", async () => {
  const watchPut = deferred<Response>();
  setup((message) =>
    message.action === 'subscribe' ? watchPut.promise : undefined
  );
  const controller = new AbortController();
  const result = edit(controller.signal);
  await flush();
  const watchId = watches()[0].id;
  controller.abort();
  expect(failure(await result)).toEqual({ reason: 'aborted', reported: false });

  // An account switch with no logout in between leaves the old client
  // running, so its watch request can still land.
  sent = [];
  const next = setup();
  await subscribe({ app: 'a', path: '/next' }, () => {});
  expect(outstanding(next).get(watchId)?.path).toBe('/next');
  watchPut.resolve(new Response(null, { status: 204 }));
  await flush();
  expect(unsubscribes()).toHaveLength(0);
  expect(outstanding(next).get(watchId)?.path).toBe('/next');
});
