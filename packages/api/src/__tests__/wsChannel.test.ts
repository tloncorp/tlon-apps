import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Urbit } from '../http-api/Urbit';
import { AuthError, ReapError } from '../http-api/types';
import type { FetchEventSourceInit } from '../http-api/fetch-event-source';

const streams = vi.hoisted(() => {
  vi.resetModules();
  return [] as FetchEventSourceInit[];
});
vi.mock('../http-api/fetch-event-source', () => ({
  fetchEventSource: vi.fn((_url, options) => {
    streams.push(options);
    void options.onopen(new Response(null, { status: 200 }), false);
    return new Promise(() => {});
  }),
}));

class Socket {
  readyState = 0;
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  sent: any[] = [];
  constructor(readonly url: string) {}
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  message(data: unknown) {
    this.onmessage?.({ data: JSON.stringify(data) });
  }
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.readyState = 3;
    this.onclose?.();
  }
}

const clients: Urbit[] = [];
function setup(mode: 'auto' | 'websocket' = 'auto') {
  const sockets: Socket[] = [];
  const fetch = vi.fn(async (_url: string, options?: RequestInit) =>
    options?.method === 'PUT' || options?.method === 'POST'
      ? new Response(null, { status: 204 })
      : new Response('~bus')
  );
  const client = new Urbit(
    'http://ship.test',
    '',
    '',
    fetch as typeof globalThis.fetch,
    undefined,
    {
      transport: mode,
      webSocketFactory: (url) => {
        const socket = new Socket(url);
        sockets.push(socket);
        return socket as unknown as WebSocket;
      },
    }
  );
  client.nodeId = '~bus';
  clients.push(client);
  return { client, sockets, fetch };
}
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(async () => {
  for (const client of clients.splice(0)) await client.delete();
  streams.length = 0;
  vi.useRealTimers();
});
const flush = () => vi.advanceTimersByTimeAsync(0);

test('one socket handles pokes, subscriptions, replay deduplication and delete', async () => {
  const { client, sockets, fetch } = setup();
  const event = vi.fn();
  const sub = client.subscribe({ app: 'test', path: '/test', event });
  await flush();
  sockets[0].open();
  expect(await sub).toBe(1);
  sockets[0].message({ eventId: 0, id: 1, response: 'diff', json: 42 });
  sockets[0].message({ eventId: 0, id: 1, response: 'diff', json: 42 });
  expect(event).toHaveBeenCalledTimes(1);
  const poke = client.poke({ app: 'hood', mark: 'helm-hi', json: 'hi' });
  await flush();
  sockets[0].message({ eventId: 1, id: 2, response: 'poke', ok: 'ok' });
  expect(await poke).toBe(2);
  expect(fetch.mock.calls.some(([, opts]) => opts?.method === 'PUT')).toBe(
    false
  );
  await client.delete();
  expect(sockets[0].sent.at(-1)[0].action).toBe('delete');
});

test('initial rejection flushes concurrent commands over HTTP and latches fallback', async () => {
  const { client, sockets, fetch } = setup();
  const a = client.subscribe({ app: 'a', path: '/a' });
  const b = client.subscribe({ app: 'b', path: '/b' });
  await flush();
  sockets[0].close();
  await Promise.all([a, b]);
  expect(
    fetch.mock.calls.filter(([, opts]) => opts?.method === 'PUT')
  ).toHaveLength(2);
  expect(streams).toHaveLength(1);
  await client.subscribe({ app: 'c', path: '/c' });
  expect(sockets).toHaveLength(1);
  expect(client.transport).toBe('sse');
});

test('forced WebSocket failure does not fall back', async () => {
  const { client, sockets, fetch } = setup('websocket');
  const sub = client.subscribe({ app: 'a', path: '/a' }).catch((e) => e);
  await flush();
  sockets[0].close();
  expect(await sub).toBeInstanceOf(Error);
  expect(fetch.mock.calls.some(([, opts]) => opts?.method === 'PUT')).toBe(
    false
  );
});

test('reconnect resumes the cursor and queues new commands without resending old ones', async () => {
  const { client, sockets } = setup();
  const statuses = vi.fn();
  client.on('status-update', statuses);
  const sub = client.subscribe({ app: 'a', path: '/a' });
  await flush();
  sockets[0].open();
  await sub;
  sockets[0].message({ eventId: 8, id: 1, response: 'diff', json: 1 });
  sockets[0].close();
  const next = client.subscribe({ app: 'b', path: '/b' });
  await vi.advanceTimersByTimeAsync(750);
  expect(sockets[1].url).toContain('last-event-id=8');
  sockets[1].open();
  await next;
  expect(sockets[1].sent).toHaveLength(1);
  expect(sockets[1].sent[0][0].app).toBe('b');
  expect(statuses).toHaveBeenLastCalledWith({
    status: 'reconnected',
    transport: 'websocket',
  });
});

test('reaped socket rotates subscriptions and rejects in-flight pokes', async () => {
  const { client, sockets } = setup();
  const sub = client.subscribe({ app: 'a', path: '/a' });
  await flush();
  sockets[0].open();
  await sub;
  const poke = client.poke({ app: 'a', mark: 'json', json: 1 }).catch((e) => e);
  await flush();
  const old = client.channelId;
  sockets[0].message({ response: 'reaped' });
  expect(await poke).toBeInstanceOf(ReapError);
  await flush();
  sockets[1].open();
  await flush();
  expect(client.channelId).not.toBe(old);
  expect(sockets[1].sent[0][0].action).toBe('subscribe');
});

test('invalid identity fails before any WebSocket or command is sent', async () => {
  const { client, sockets } = setup();
  client.nodeId = '~zod';
  await expect(
    client.subscribe({ app: 'a', path: '/a' })
  ).rejects.toBeInstanceOf(AuthError);
  expect(sockets).toHaveLength(0);
});

test('heartbeat prevents idle reconnects, silence triggers recovery', async () => {
  const { client, sockets } = setup();
  const sub = client.subscribe({ app: 'a', path: '/a' });
  await flush();
  sockets[0].open();
  await sub;
  await vi.advanceTimersByTimeAsync(20000);
  sockets[0].message({ response: 'ping' });
  await vi.advanceTimersByTimeAsync(20000);
  expect(sockets).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(15750);
  expect(sockets).toHaveLength(2);
  expect(sockets[1].url).toContain('reconnect=true');
  expect(sockets[1].url).not.toContain('last-event-id');
});
