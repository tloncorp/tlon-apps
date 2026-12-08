import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import * as api from '@tloncorp/api';
import type { PresenceStatus } from '@tloncorp/api';

import {
  getPresenceEpisode,
  observePresence,
  observePresenceChange,
} from './presenceLens';

const stub = vi.hoisted(() => ({
  generation: 1,
  permit: vi.fn(),
  record: vi.fn(),
}));
vi.mock('@tloncorp/api', async (original) => ({
  ...(await original<typeof api>()),
  getClientGeneration: () => stub.generation,
  mayRecordPresence: stub.permit,
  recordPresenceReceipt: stub.record,
}));
vi.mock('../debug', () => ({
  getPresenceClientInfo: () => ({ client: 'test', platform: 'web' }),
}));

const status = (sequence: number): PresenceStatus => ({
  contextId: '~zod',
  key: { topic: 'computing', context: '/dm/~zod', ship: '~zod' },
  display: {
    text: 'The PDF',
    icon: null,
    blob: JSON.stringify({
      protocol: 'tlon.computing-status.v1',
      thinking: true,
      toolCalls: [],
      episodeId: '0v1.abcd',
      sequence,
    }),
  },
  timing: { since: 100, timeout: '~s30' },
});

beforeEach(() => {
  ++stub.generation;
  stub.record.mockReset();
  stub.permit.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
});

test('ordered store/exposure/clear receipts are gated, with exact text only on a shown receipt', async () => {
  stub.permit.mockResolvedValue(true);
  const st = status(1);
  observePresenceChange(undefined, st, 'init');
  observePresenceChange(st, st, 'set');
  observePresence(
    {
      bot: '~zod',
      episode: '0v1.abcd',
      sequence: 1,
      generation: stub.generation,
    },
    {
      step: 'shown',
      surface: 'conversation',
      reason: 'computing',
      text: 'A ➝ B…',
    }
  );
  observePresenceChange(st, undefined, 'clear');
  await vi.waitFor(() => expect(stub.record).toHaveBeenCalledTimes(3));
  expect(stub.permit).toHaveBeenCalledTimes(1);
  expect(
    stub.record.mock.calls.map(([e]) => [e.step, e.detail.seq, e.detail.text])
  ).toEqual([
    ['received', 1, undefined],
    ['shown', 2, 'A ➝ B…'],
    ['cleared', 3, undefined],
  ]);
});

test('a rejected bot and a pending trust check across account changes send nothing', async () => {
  stub.permit.mockResolvedValueOnce(false);
  observePresenceChange(undefined, status(1), 'set');
  await vi.waitFor(() => expect(stub.permit).toHaveBeenCalledTimes(1));
  ++stub.generation;
  let resolve!: (v: boolean) => void;
  stub.permit.mockReturnValueOnce(
    new Promise((r) => {
      resolve = r;
    })
  );
  observePresenceChange(undefined, status(1), 'set');
  await vi.waitFor(() => expect(stub.permit).toHaveBeenCalledTimes(2));
  ++stub.generation;
  resolve(true);
  await Promise.resolve();
  await Promise.resolve();
  expect(stub.record).not.toHaveBeenCalled();
});

test('retains every renewal timestamp and wire sequence, followed by the actual clear', async () => {
  stub.permit.mockResolvedValue(true);
  observePresenceChange(undefined, status(1), 'set');
  for (let seq = 2; seq <= 9; seq++) {
    observePresenceChange(status(seq - 1), status(seq), 'set');
  }
  observePresenceChange(status(9), undefined, 'clear');
  await vi.waitFor(() => expect(stub.record).toHaveBeenCalledTimes(10));
  const events = stub.record.mock.calls.map(([e]) => e);
  expect(events.map((e) => e.detail.sequence)).toEqual([
    1, 2, 3, 4, 5, 6, 7, 8, 9, 9,
  ]);
  expect(events.every((e) => typeof e.at === 'number')).toBe(true);
  expect(events.at(-1)?.step).toBe('cleared');
});

test.each<[string, unknown, number]>([
  ['Gall nack', 'Poke rejected', 1],
  ['unsupported desk', new api.DeskUnsupportedError('receipt', '1', 'flag'), 1],
  ['auth failure', new api.AuthError('invalid session'), 1],
  ['forbidden', new api.BadResponseError(403, ''), 1],
  ['rate limited', new api.BadResponseError(429, ''), 1],
  ['invalid body', new TypeError('Converting circular structure to JSON'), 1],
  ['unknown failure', new Error('unknown'), 1],
  ['network outage', new TypeError('Network request failed'), 2],
  ['server unavailable', new api.BadResponseError(503, ''), 2],
])('bounds retries for %s', async (_label, error, attempts) => {
  vi.useFakeTimers();
  stub.permit.mockResolvedValue(true);
  stub.record.mockRejectedValue(error);
  observePresenceChange(undefined, status(1), 'set');
  await vi.advanceTimersByTimeAsync(5_000);
  expect(stub.record).toHaveBeenCalledTimes(attempts);
  if (attempts === 2) {
    expect(stub.record.mock.calls[1][0]).toBe(stub.record.mock.calls[0][0]);
  }
});

test('switching accounts during the retry delay discards the original receipt', async () => {
  vi.useFakeTimers();
  stub.permit.mockResolvedValue(true);
  stub.record.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  observePresenceChange(undefined, status(1), 'set');
  await vi.advanceTimersByTimeAsync(0);
  expect(stub.record).toHaveBeenCalledTimes(1);
  ++stub.generation;
  observePresenceChange(undefined, status(2), 'set');
  await vi.advanceTimersByTimeAsync(5_000);
  expect(
    stub.record.mock.calls.map(([event]) => event.detail.sequence)
  ).toEqual([1, 2]);
  expect(stub.permit).toHaveBeenCalledTimes(2);
});

test('a cached status rendered or cleared after changing accounts stays with the original login', async () => {
  stub.permit.mockResolvedValue(true);
  const cached = status(1);
  observePresenceChange(undefined, cached, 'set');
  await vi.waitFor(() => expect(stub.record).toHaveBeenCalledTimes(1));
  ++stub.generation;
  observePresence(getPresenceEpisode(cached)!, {
    step: 'shown',
    surface: 'conversation',
    reason: 'computing',
    text: 'Old login',
  });
  observePresenceChange(cached, undefined, 'clear');
  await Promise.resolve();
  expect(stub.record).toHaveBeenCalledTimes(1);
});
