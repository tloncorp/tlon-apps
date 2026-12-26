import { Channel } from '@tauri-apps/api/core';
import { mockIPC } from '@tauri-apps/api/mocks';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { desktopFetch } from './desktop';

const invoke = vi.fn();
const url = 'https://ship.example/~/channel/1';

beforeEach(() => {
  vi.stubGlobal('window', { crypto });
  mockIPC(invoke);
});
afterEach(() => {
  vi.unstubAllGlobals();
  invoke.mockReset();
});

test('starts reading Eyre before EOF and cancels a pending read on abort', async () => {
  const abort = new AbortController();
  const response = desktopFetch(url, {
    headers: { Accept: 'text/event-stream', 'Last-Event-ID': '7' },
    signal: abort.signal,
  });
  const [command, { request, events }] = invoke.mock.calls[0];
  expect(command).toBe('ship_request');
  expect(request.headers).toEqual({
    accept: 'text/event-stream',
    'last-event-id': '7',
  });
  events.onmessage({ status: 200 });
  const reader = (await response).body!.getReader();
  const bytes = new TextEncoder().encode('data: update\n\n');
  events.onmessage(bytes.buffer);
  expect(await reader.read()).toEqual({ done: false, value: bytes });
  const next = reader.read();
  abort.abort();
  await expect(next).rejects.toMatchObject({ name: 'AbortError' });
  expect(invoke).toHaveBeenLastCalledWith('cancel_request', { id: events.id });
});

test('returns error responses as bytes and preserves empty PUT responses', async () => {
  invoke.mockImplementationOnce((_, { events }: { events: Channel }) => {
    events.onmessage({ status: 403 });
    events.onmessage(Uint8Array.of(0xff, 0x00).buffer);
    events.onmessage(null);
  });
  const denied = await desktopFetch(url);
  expect(denied.status).toBe(403);
  expect(new Uint8Array(await denied.arrayBuffer())).toEqual(
    Uint8Array.of(0xff, 0x00)
  );

  invoke.mockImplementationOnce((_, { events }) => {
    events.onmessage({ status: 204 });
    events.onmessage(null);
  });
  const empty = await desktopFetch(url, { method: 'PUT', body: '[]' });
  expect(invoke.mock.calls[1][1].request).toMatchObject({
    url,
    method: 'PUT',
    body: '[]',
  });
  expect(empty.body).toBeNull();
});
