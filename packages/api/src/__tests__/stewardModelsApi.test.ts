import { beforeEach, expect, test, vi } from 'vitest';

import {
  getStewardModels,
  subscribeToStewardModels,
} from '../client/stewardModelsApi';
import { scry, subscribe } from '../client/urbit';

vi.mock('../client/urbit', () => ({
  DeskUnsupportedError: class DeskUnsupportedError extends Error {},
  getDeskSupportsBotModelsState: vi.fn(() => true),
  scry: vi.fn(),
  subscribe: vi.fn(async () => 7),
  unsubscribe: vi.fn(),
}));

const models = {
  default: { provider: 'anthropic', model: 'prime-x' },
  pinned: { 'dm/~zod': { provider: 'openrouter', model: 'some/model' } },
  partial: false,
};

beforeEach(() => {
  vi.clearAllMocks();
});

test('reads every entry from the own ship', async () => {
  vi.mocked(scry).mockResolvedValue({ '~bus': models });
  await expect(getStewardModels()).resolves.toEqual({ '~bus': models });
  expect(scry).toHaveBeenCalledWith(
    expect.objectContaining({ app: 'steward', path: '/v1/models' })
  );
});

test('the feed emits typed updates with the id they came on', async () => {
  const onUpdate = vi.fn();
  const onRejected = vi.fn();
  const onQuit = vi.fn();
  await expect(
    subscribeToStewardModels(onUpdate, onRejected, onQuit)
  ).resolves.toBe(7);
  const [endpoint, handler, rejected, options] =
    vi.mocked(subscribe).mock.calls[0];
  expect(endpoint).toEqual({ app: 'steward', path: '/v1/models/entries' });
  expect(rejected).toBe(onRejected);
  expect(options).toEqual({ onQuit });

  handler({ set: { ship: '~bus', models } }, 9);
  handler({ gone: { ship: '~bus' } }, 9);
  handler({ drop: { ship: '~bus' } }, 10);
  expect(onUpdate.mock.calls).toEqual([
    [{ type: 'set', ship: '~bus', models }, 9],
    [{ type: 'gone', ship: '~bus' }, 9],
    [{ type: 'unknown' }, 10],
  ]);
});
