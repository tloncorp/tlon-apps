import { beforeEach, expect, test, vi } from 'vitest';

import {
  getStewardCommandLists,
  subscribeToStewardCommands,
} from '../client/stewardCommandsApi';
import { scry, subscribe } from '../client/urbit';

vi.mock('../client/urbit', () => ({
  DeskUnsupportedError: class DeskUnsupportedError extends Error {},
  getDeskSupportsBotCommandsState: vi.fn(() => true),
  scry: vi.fn(),
  subscribe: vi.fn(async () => 7),
}));

const lists = {
  '~bus': [
    {
      name: 'help',
      description: 'List conversation commands',
      ownerOnly: false,
    },
    {
      name: 'forget',
      description: 'Forget a memory without erasing source history',
      hint: 'name',
      ownerOnly: true,
      args: [{ type: 'word', help: 'name', optional: false }],
    },
    {
      name: 'zdr',
      description: 'Show or set zero data retention routing',
      hint: '[on | off]',
      ownerOnly: false,
      args: [
        {
          type: { fork: [{ tell: 'on' }, { tell: 'off' }] },
          help: 'switch',
          optional: true,
        },
      ],
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
});

test('reads every list from the own ship', async () => {
  vi.mocked(scry).mockResolvedValue(lists);
  await expect(getStewardCommandLists()).resolves.toEqual(lists);
  expect(scry).toHaveBeenCalledWith(
    expect.objectContaining({ app: 'steward', path: '/v1/commands' })
  );
});

test('the feed emits typed updates with the id they came on', async () => {
  const onUpdate = vi.fn();
  const onRejected = vi.fn();
  const onQuit = vi.fn();
  await expect(
    subscribeToStewardCommands(onUpdate, onRejected, onQuit)
  ).resolves.toBe(7);
  const [endpoint, handler, rejected, options] =
    vi.mocked(subscribe).mock.calls[0];
  expect(endpoint).toEqual({ app: 'steward', path: '/v1/commands/lists' });
  expect(rejected).toBe(onRejected);
  expect(options).toEqual({ onQuit });

  handler({ set: { ship: '~bus', commands: lists['~bus'] } }, 9);
  handler({ gone: { ship: '~bus' } }, 9);
  handler({ drop: { ship: '~bus' } }, 10);
  expect(onUpdate.mock.calls).toEqual([
    [{ type: 'set', ship: '~bus', commands: lists['~bus'] }, 9],
    [{ type: 'gone', ship: '~bus' }, 9],
    [{ type: 'unknown' }, 10],
  ]);
});
